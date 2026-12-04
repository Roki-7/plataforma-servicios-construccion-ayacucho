import type { DataSource } from 'typeorm';
import type { DirectorioDeCorreos, PlazosDeRespuesta } from '../api-publica.js';
import type { TransporteCorreo } from '../aplicacion/puertos/correo-seguridad.js';
import { plantillaAviso } from '../dominio/plantillas-correo.js';
import { arrendamientoSegundos, esperaTrasIntento, fallosParaSuspender, loteMaximo, maximoDeIntentos, motivosTransitorios, recuperacion, suspensionMs, type MotivoDeEntrega } from '../dominio/reglas-entrega.js';

interface Reclamado { id: string; cuenta_destinatario_id: string; tipo: string; contratacion_id: string | null; intentos_entrega: number; prioridad: number }
export interface OpcionesWorkerAvisos {
  /** `PUBLIC_URL`: de aquí salen el enlace del correo y el dominio del `Message-ID`. */
  readonly urlPublica: string;
  /** Reloj en milisegundos para la recuperación y la suspensión. Por omisión, `Date.now`. Las esperas de reintento usan el reloj de la base de datos. */
  readonly ahora?: () => number;
  readonly intervaloMs?: number;
}

/**
 * Entrega por correo de los avisos de negocio (006). Independiente de `WorkerCorreo` (001): otra tabla, otras plantillas, otro estado.
 *
 * Nunca mantiene una conexión ni una transacción de PostgreSQL abierta durante el SMTP (FR-610): reclama el aviso con una sola sentencia, resuelve la dirección, envía y registra
 * el resultado con otra sentencia. El reclamo usa `FOR UPDATE SKIP LOCKED` y un arrendamiento; el resultado solo se escribe si el contador de intentos sigue siendo el del reclamo,
 * así un proceso rezagado no pisa a quien reclamó después. Un reenvío tras una confirmación perdida repite el mismo `Message-ID` (duplicado excepcional aceptado, D9).
 */
export class WorkerAvisosNegocio {
  private timer: ReturnType<typeof setInterval> | undefined;
  private trabajando: Promise<void> | undefined;
  private fallos = 0; private suspendidaHasta = 0;
  private ultimoExito = Number.NEGATIVE_INFINITY; private ultimaSonda = Number.NEGATIVE_INFINITY; private ultimaLiberacion = Number.NEGATIVE_INFINITY;
  private readonly dominio: string;
  constructor(private readonly db: DataSource, private readonly transporte: TransporteCorreo, private readonly directorio: DirectorioDeCorreos, private readonly plazos: PlazosDeRespuesta,
    private readonly opciones: OpcionesWorkerAvisos) { this.dominio = new URL(opciones.urlPublica).hostname; }

  private ahora(): number { return this.opciones.ahora?.() ?? Date.now(); }

  iniciar(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { if (!this.trabajando) { this.trabajando = this.paso().catch(() => undefined).finally(() => { this.trabajando = undefined; }); } }, this.opciones.intervaloMs ?? 1000);
    this.timer.unref();
  }
  async detener(): Promise<void> { if (this.timer) clearInterval(this.timer); this.timer = undefined; await this.trabajando; }

  /** Un paso: cierra arrendamientos agotados, recupera si corresponde y procesa hasta `loteMaximo` avisos de forma secuencial. */
  async paso(): Promise<void> {
    if (!this.db.isInitialized || this.ahora() < this.suspendidaHasta) return;
    await this.db.query(`UPDATE avisos_negocio SET entrega_correo = 'FALLIDO', motivo_entrega = 'ENTREGA_NO_CONFIRMADA', lease_hasta = NULL
      WHERE entrega_correo = 'ENVIANDO' AND intentos_entrega >= ${maximoDeIntentos} AND lease_hasta < clock_timestamp()`);
    await this.recuperar();
    for (let i = 0; i < loteMaximo; i++) {
      const fila = await this.reclamar();
      if (!fila) return;
      await this.entregar(fila);
      if (this.ahora() < this.suspendidaHasta) return;
    }
  }

  private async reclamar(): Promise<Reclamado | undefined> {
    const r = await this.db.query(`UPDATE avisos_negocio a SET entrega_correo = 'ENVIANDO', intentos_entrega = a.intentos_entrega + 1, lease_hasta = clock_timestamp() + ($1::integer * interval '1 second')
      WHERE a.id = (SELECT id FROM avisos_negocio
        WHERE (entrega_correo = 'PENDIENTE' AND proximo_intento_en <= clock_timestamp()) OR (entrega_correo = 'ENVIANDO' AND lease_hasta < clock_timestamp() AND intentos_entrega < ${maximoDeIntentos})
        ORDER BY prioridad DESC, proximo_intento_en, id FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING a.id, a.cuenta_destinatario_id, a.tipo, a.contratacion_id, a.intentos_entrega, a.prioridad`, [arrendamientoSegundos]) as unknown;
    const filas = (Array.isArray(r) && Array.isArray(r[0]) ? r[0] : r) as Reclamado[];
    return filas[0];
  }

  private async entregar(f: Reclamado): Promise<void> {
    let omitir: MotivoDeEntrega | undefined; let correo: string | null = null;
    try {
      if (f.prioridad === 1 && f.contratacion_id) {
        const abiertos = await this.plazos.abiertosPara(f.cuenta_destinatario_id, [f.contratacion_id.toLowerCase()]);
        if (!abiertos.has(f.contratacion_id.toLowerCase())) omitir = 'PLAZO_VENCIDO';
      }
      if (!omitir) { correo = await this.directorio.correoDe(f.cuenta_destinatario_id); if (!correo) omitir = 'SIN_CORREO'; }
    } catch { await this.fallar(f); return; }
    if (omitir) { await this.cerrar(f, `entrega_correo = 'OMITIDO', motivo_entrega = $3::text, lease_hasta = NULL`, [omitir]); return; }
    try {
      const mensaje = plantillaAviso(this.opciones.urlPublica, f.prioridad === 1);
      await this.transporte.enviar({ id: f.id, destinatario: correo!, asunto: mensaje.asunto, texto: mensaje.texto, messageId: `<${f.id}@${this.dominio}>`,
        cabeceras: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' } });
    } catch { await this.fallar(f); return; }
    this.fallos = 0; this.ultimoExito = this.ahora();
    await this.cerrar(f, `entrega_correo = 'ENVIADO', enviado_en = clock_timestamp(), motivo_entrega = NULL, lease_hasta = NULL`);
  }

  /** Fallo transitorio: reintento con espera o, en el intento 8, `FALLIDO`. Tres fallos seguidos suspenden el proceso 30 s. */
  private async fallar(f: Reclamado): Promise<void> {
    if (f.intentos_entrega >= maximoDeIntentos) await this.cerrar(f, `entrega_correo = 'FALLIDO', motivo_entrega = 'SMTP_NO_DISPONIBLE', lease_hasta = NULL`);
    else await this.cerrar(f, `entrega_correo = 'PENDIENTE', motivo_entrega = 'SMTP_NO_DISPONIBLE', lease_hasta = NULL, proximo_intento_en = clock_timestamp() + ($3::integer * interval '1 second')`, [esperaTrasIntento(f.intentos_entrega)]);
    if (++this.fallos >= fallosParaSuspender) { this.fallos = 0; this.suspendidaHasta = this.ahora() + suspensionMs; }
  }

  /** Escribe el resultado solo si el aviso sigue en el intento reclamado. */
  private async cerrar(f: Reclamado, asignaciones: string, extra: readonly unknown[] = []): Promise<void> {
    await this.db.query(`UPDATE avisos_negocio SET ${asignaciones} WHERE id = $1::uuid AND entrega_correo = 'ENVIANDO' AND intentos_entrega = $2::smallint`, [f.id, f.intentos_entrega, ...extra]);
  }

  /**
   * Recuperación automática de `FALLIDO` transitorios (H1, EQ-08). Con un envío exitoso reciente libera una tanda; si no, una sonda (un solo envío) cada `sondaMs`.
   * Solo avisos de la ventana de 24 h, a lo sumo `maximoPorAviso` liberaciones por aviso, y nunca los `OMITIDO`. `SKIP LOCKED` evita que dos procesos tomen el mismo aviso.
   */
  async recuperar(): Promise<number> {
    const ahora = this.ahora(); const sano = ahora - this.ultimoExito <= recuperacion.sanoMs;
    if (sano ? ahora - this.ultimaLiberacion < recuperacion.liberacionMs : ahora - this.ultimaSonda < recuperacion.sondaMs) return 0;
    if (sano) this.ultimaLiberacion = ahora; else this.ultimaSonda = ahora;
    const motivos = motivosTransitorios.map(m => `'${m}'`).join(',');
    const r = await this.db.query(`UPDATE avisos_negocio a SET entrega_correo = 'PENDIENTE', intentos_entrega = $1::smallint, proximo_intento_en = clock_timestamp(), lease_hasta = NULL,
        recuperaciones = a.recuperaciones + $2::smallint
      WHERE a.id IN (SELECT id FROM avisos_negocio WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN (${motivos})
        AND creado_en > clock_timestamp() - ($3::integer * interval '1 hour') AND recuperaciones < $4::integer
        ORDER BY prioridad DESC, creado_en, id FOR UPDATE SKIP LOCKED LIMIT $5::integer) RETURNING a.id`,
      [sano ? 0 : recuperacion.intentosDeSonda, sano ? 1 : 0, recuperacion.ventanaHoras, recuperacion.maximoPorAviso, sano ? recuperacion.tandaMaxima : 1]) as unknown;
    const filas = (Array.isArray(r) && Array.isArray(r[0]) ? r[0] : r) as unknown[];
    return filas.length;
  }
}
