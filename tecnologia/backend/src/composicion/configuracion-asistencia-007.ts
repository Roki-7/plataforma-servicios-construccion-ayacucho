import type { InterpreteNecesidad007 } from '../modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { LimitesAsistencia007 } from '../modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';

export type ConfiguracionAsistencia007 =
  | { readonly modo: 'deshabilitada' }
  | {
    readonly modo: 'simulada';
    readonly demostracion: string;
    readonly interprete: InterpreteNecesidad007;
    readonly limites?: LimitesAsistencia007;
  }
  /**
   * Demostración privada con Gemini real (`asistencia-gemini-privada-007.ts`). Solo la construye `configurarAsistenciaDesdeEntorno007` a partir de
   * variables explícitas, y solo atiende a las cuentas de `cuentasPermitidas`. No es el modo público `gemini`, que sigue rechazado.
   */
  | {
    readonly modo: 'gemini-demo-privada';
    readonly demostracion: string;
    readonly interprete: InterpreteNecesidad007;
    readonly limites: LimitesAsistencia007;
    readonly cuentasPermitidas: ReadonlySet<string>;
  };

export function configurarAsistencia007(valor: string | undefined, simulador?: Omit<Extract<ConfiguracionAsistencia007, { modo: 'simulada' }>, 'modo'>): ConfiguracionAsistencia007 {
  if (valor === undefined || valor === 'deshabilitada') return { modo: 'deshabilitada' };
  if (valor === 'simulada' && simulador) return { modo: 'simulada', ...simulador };
  throw new Error('La asistencia 007 requiere modo deshabilitado o un simulador inyectado en validación.');
}
