import pg from 'pg';
import { motivosTransitorios, recuperacion } from '../src/modulos/notificaciones/dominio/reglas-entrega.js';
import { exigirBase003, leerConfiguracion003 } from './entorno-003.js';

// `avisos:reencolar` (006, respaldo manual de la recuperación automática, H1). Vuelve a poner en PENDIENTE los avisos FALLIDOS por motivos transitorios (SMTP_NO_DISPONIBLE y ENTREGA_NO_CONFIRMADA)
// de la base dedicada. Sin `--confirmar` solo cuenta (simulacro). Nunca toca avisos OMITIDOS ni FALLIDOS por motivos permanentes. No imprime correos ni identificadores: solo cantidades.
// Opciones: --horas N (antigüedad máxima del aviso, por omisión 24) · --limite N (máximo de avisos, por omisión 100, tope 1000) · --confirmar.
const valor = (nombre: string, porOmision: number, tope: number): number => {
  const i = process.argv.indexOf(nombre); if (i < 0) return porOmision;
  const n = Number(process.argv[i + 1]); if (!Number.isInteger(n) || n < 1 || n > tope) throw new Error(`El valor de ${nombre} debe ser un entero entre 1 y ${tope}.`);
  return n;
};
const cliente = new pg.Client({ connectionString: exigirBase003((await leerConfiguracion003())['DATABASE_URL']).href });
try {
  const horas = valor('--horas', recuperacion.ventanaHoras, 720); const limite = valor('--limite', recuperacion.tandaMaxima, 1000); const confirmar = process.argv.includes('--confirmar');
  await cliente.connect();
  const motivos = motivosTransitorios.map(m => `'${m}'`).join(',');
  const candidatos = `SELECT id FROM avisos_negocio WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN (${motivos}) AND creado_en > clock_timestamp() - ($1::integer * interval '1 hour')
    ORDER BY prioridad DESC, creado_en, id FOR UPDATE SKIP LOCKED LIMIT $2::integer`;
  if (!confirmar) {
    const r = await cliente.query(`SELECT count(*)::int AS n FROM (SELECT id FROM avisos_negocio WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN (${motivos}) AND creado_en > clock_timestamp() - ($1::integer * interval '1 hour') LIMIT $2::integer) t`, [horas, limite]);
    process.stdout.write(`Simulacro: ${r.rows[0].n} aviso(s) se volverían a encolar. Use --confirmar para aplicarlo.\n`);
  } else {
    const r = await cliente.query(`UPDATE avisos_negocio SET entrega_correo = 'PENDIENTE', intentos_entrega = 0, proximo_intento_en = clock_timestamp(), lease_hasta = NULL WHERE id IN (${candidatos}) RETURNING id`, [horas, limite]);
    process.stdout.write(`Avisos vueltos a encolar: ${r.rowCount ?? 0}.\n`);
  }
} catch (error) {
  process.stderr.write(`No se pudieron reencolar los avisos: ${error instanceof Error ? error.message.slice(0, 120) : 'error desconocido'}\n`); process.exitCode = 1;
} finally { await cliente.end().catch(() => undefined); }
