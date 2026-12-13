import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { crearAplicacionCompleta007 } from '../../../src/composicion/aplicacion-007.js';
import { configurarAsistenciaDesdeEntorno007, reservaNanoDemo007 } from '../../../src/composicion/asistencia-gemini-privada-007.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import {
  GeminiInteractions007, type PeticionTransporte007, type RespuestaTransporte007, urlInteracciones007,
} from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { asegurarDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { baseAislada007, configuracion007, opcionesPrueba007 } from '../../soporte/asistente-ia/entorno.js';
import { sembrar007 } from '../../soporte/asistente-ia/fixtures.js';
import { casos007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/**
 * Demostración privada `gemini-demo-privada` (2026-12-13) compuesta como en el despliegue: configuración desde el entorno, adaptador real
 * `GeminiInteractions007` y admisión duradera en PostgreSQL aislado. **El transporte HTTPS está simulado**: ninguna petición sale a la red ni usa una clave real.
 * Comprueba por HTTP la lista cerrada de cuentas, la privacidad, la cuota por cuenta, el tope de intentos (10 en la configuración inicial) y la degradación.
 */
const CLAVE = 'CLAVE-FICTICIA-INTEGRACION-0123456789-NO-REAL';

interface Proveedor { readonly llamadas: PeticionTransporte007[]; fallar: boolean }
const respuesta = (status: number, cuerpo: unknown): RespuestaTransporte007 => {
  const texto = JSON.stringify(cuerpo);
  return { status, headers: { get: () => null }, text: async () => texto };
};
const salida = { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Albañilería' }] };
const interaccion = { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(salida) }] }],
  usage: { total_input_tokens: 500, total_output_tokens: 20, total_thought_tokens: 0 } };

describe('demostración privada con Gemini (transporte simulado) sobre PostgreSQL aislado', () => {
  let base: Awaited<ReturnType<typeof baseAislada007>>;
  let datos: Awaited<ReturnType<typeof sembrar007>>;
  const abiertas: { cerrar: () => Promise<void> }[] = [];

  beforeAll(async () => {
    base = await baseAislada007();
    await aplicarMigracion007(base.url);
    datos = await sembrar007(base.url);
  });
  afterAll(async () => {
    for (const a of abiertas) await a.cerrar().catch(() => undefined);
    if (base) await base.cerrar();
  });

  /** Composición `oferta-007` con la configuración del entorno, como `iniciarOferta007`, y la fila de control creada por la preparación aditiva. */
  async function montar(intentos: string) {
    const proveedor: Proveedor = { llamadas: [], fallar: false };
    const demostracion = randomUUID();
    const asistencia = configurarAsistenciaDesdeEntorno007({
      ASISTENCIA_IA_MODO: 'gemini-demo-privada', ASISTENCIA_IA_DEMOSTRACION: demostracion, ASISTENCIA_IA_CUENTAS_PERMITIDAS: datos.cliente.id,
      ASISTENCIA_IA_MAX_INTENTOS: intentos, GEMINI_API_KEY: CLAVE,
    }, o => new GeminiInteractions007({ ...o, transporte: async (url, peticion) => {
      expect(url).toBe(urlInteracciones007);
      proveedor.llamadas.push(peticion);
      return proveedor.fallar ? respuesta(500, { error: { message: 'simulado' } }) : respuesta(200, interaccion);
    } }));
    const config = configuracion007(base.url);
    const aplicacion = await crearAplicacionCompleta007(config, { ...opcionesPrueba007, asistencia });
    abiertas.push({ cerrar: () => aplicacion.app.close() });
    expect(await asegurarDemostracion007(aplicacion.db, demostracion)).toBe(true);
    const http = request(aplicacion.app.getHttpServer());
    const interpretar = (descripcion: string, token = datos.tokens.cliente) => http.post('/api/v1/busquedas/interpretacion')
      .set('Origin', config.origen).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', randomUUID()).send({ descripcion });
    const confirmar = (cuerpo: object) => http.post('/api/v1/busquedas/confirmacion')
      .set('Origin', config.origen).set('Authorization', `Bearer ${datos.tokens.cliente}`).send(cuerpo);
    const estado = async () => (await aplicacion.db.query('SELECT intentos, coste::text AS coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [demostracion]) as
      { intentos: number; coste: string }[])[0]!;
    return { proveedor, http, interpretar, confirmar, estado };
  }

  it('la cuenta permitida recibe la sugerencia y la confirmación devuelve la oferta real; el resto no llega al proveedor', async () => {
    const e = await montar('10');
    const r = await e.interpretar(casos007.muro);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'PROPUESTA', alternativas: [{ filtro: 'categoria', nombre: 'Albañilería', nombrePadre: 'Construcción' }] });
    expect(e.proveedor.llamadas).toHaveLength(1);
    expect(e.proveedor.llamadas[0]!.headers['x-goog-api-key']).toBe(CLAVE);
    expect(JSON.parse(e.proveedor.llamadas[0]!.body)).toMatchObject({ store: false, model: 'gemini-3.5-flash-lite' });
    const a = r.body.alternativas[0] as { filtro: string; clasificacionId: string };
    const c = await e.confirmar({ tipo: 'servicios', criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId } });
    expect(c.status).toBe(200);
    expect(c.body.tipo).toBe('servicios');
    expect(c.body.resultados.total).toBeGreaterThan(0);

    // Cuenta con perfil cliente fuera de la lista: indisponibilidad permanente, sin envío.
    const ajena = await e.interpretar(casos007.muro, datos.tokens.doble);
    expect([ajena.status, ajena.body.codigo, ajena.body.detalles]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE', [{ motivo: 'deshabilitada' }]]);
    // Sin perfil cliente: el rechazo de 001 no cambia.
    expect((await e.interpretar(casos007.muro, datos.tokens.prestador)).status).toBe(403);
    // Datos personales: se piden corregir antes de admitir.
    expect((await e.interpretar('Llamar al 900 000 001 para reparar el muro')).status).toBe(422);
    expect(e.proveedor.llamadas).toHaveLength(1);
    expect(JSON.stringify(ajena.body)).not.toContain(CLAVE);
  });

  it('conserva la cuota por cuenta: el cuarto intento del minuto responde 429 sin envío', async () => {
    const e = await montar('10');
    for (let i = 0; i < 3; i++) expect((await e.interpretar(`${casos007.fuga} ${i}`)).status).toBe(200);
    const cuarto = await e.interpretar(`${casos007.fuga} 3`);
    expect([cuarto.status, cuarto.body.codigo]).toEqual([429, 'LIMITE_ASISTENCIA_ALCANZADO']);
    expect(e.proveedor.llamadas).toHaveLength(3);
    expect(await e.estado()).toEqual({ intentos: 3, coste: String(3 * reservaNanoDemo007) });
  });

  it('respeta el tope de intentos de la demostración: agotado, responde 429 de presupuesto sin envío', async () => {
    const e = await montar('2');
    expect((await e.interpretar(`${casos007.muro} uno`)).status).toBe(200);
    expect((await e.interpretar(`${casos007.muro} dos`)).status).toBe(200);
    const tercero = await e.interpretar(`${casos007.muro} tres`);
    expect([tercero.status, tercero.body.codigo]).toEqual([429, 'PRESUPUESTO_ASISTENCIA_AGOTADO']);
    expect(e.proveedor.llamadas).toHaveLength(2);
    expect(await e.estado()).toEqual({ intentos: 2, coste: String(2 * reservaNanoDemo007) });
  });

  it('si Gemini falla responde 503 y la búsqueda manual sigue respondiendo', async () => {
    const e = await montar('10');
    e.proveedor.fallar = true;
    const r = await e.interpretar(casos007.muro);
    expect([r.status, r.body.codigo]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']);
    expect(e.proveedor.llamadas).toHaveLength(1);
    expect((await e.http.get('/api/v1/servicios?pagina=1&tamano=10')).status).toBe(200);
  });
});
