import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { UsuariosAcceso } from '../../usuarios-acceso/api-publica.js';
import type { ConfirmarBusquedaAsistida, EntradaConfirmacion007 } from '../aplicacion/confirmar-busqueda-asistida.js';
import type { InterpretarBusqueda } from '../aplicacion/interpretar-busqueda.js';
import type { Alternativa007, Propuesta007, Resultados007 } from '../aplicacion/puertos/asistencia-ia.js';
import { paginaPublica, prestadorResumen, servicioPublico } from './representacion-publica.js';
import { autorizarAsistencia } from './autorizacion-asistencia.js';

export const ASISTENCIA_007 = Symbol('Casos de uso de la búsqueda asistida 007');
export const USUARIOS_ASISTENCIA_007 = Symbol('UsuariosAcceso para la búsqueda asistida 007');

/** Sin intérprete (modo deshabilitado) la interpretación responde 503 y la confirmación sigue disponible: no invoca al proveedor. */
export interface ServiciosAsistencia007 {
  readonly interpretar?: InterpretarBusqueda;
  readonly confirmar: ConfirmarBusquedaAsistida;
  /** Restricción de cuentas de la composición (demostración privada). Ausente o `true`: la cuenta puede pedir interpretaciones. */
  readonly cuentaAdmitida?: (cuentaId: string) => boolean;
}

const alternativa = (a: Alternativa007) => ({
  filtro: a.filtro, clasificacionId: a.clasificacionId, nombre: a.nombre, categoriaPadreId: a.categoriaPadreId, nombrePadre: a.nombrePadre,
});
/** Representación cerrada por lista explícita de campos: solo estados y alternativas validadas por WasiMaki. */
const propuesta = (p: Propuesta007) => p.estado === 'PROPUESTA'
  ? { estado: p.estado, alternativas: p.alternativas.map(alternativa) }
  : { estado: p.estado, mensaje: p.mensaje };
const resultados = (r: Resultados007) => r.tipo === 'servicios'
  ? { tipo: r.tipo, resultados: paginaPublica(r.resultados, servicioPublico) }
  : { tipo: r.tipo, resultados: paginaPublica(r.resultados, prestadorResumen) };

/**
 * Dos operaciones de la 007 bajo `/busquedas`. `configurarApi` valida antes Origin, `Idempotency-Key`, límite de cuerpo y esquema cerrado. La cuenta se obtiene
 * exclusivamente de la sesión vigente y el perfil cliente se exige con `UsuariosAcceso.exigir` (D-701) antes de tocar cuota, intérprete o búsqueda.
 */
@Controller('busquedas')
export class BusquedasAsistidasController {
  constructor(@Inject(ASISTENCIA_007) private readonly servicios: ServiciosAsistencia007,
    @Inject(USUARIOS_ASISTENCIA_007) private readonly usuarios: Pick<UsuariosAcceso, 'exigir'>) {}

  @Post('interpretacion') @HttpCode(200)
  async interpretar(@Req() req: Request, @Body() cuerpo: unknown) {
    // El plazo backend (≤ 7 s) empieza al recibir la solicitud: autorización, admisión, espera externa y cierre cuentan dentro de él.
    const plazo = this.servicios.interpretar?.iniciarPlazo();
    const { identidad } = await autorizarAsistencia(this.usuarios, req.headers.authorization);
    // Una cuenta fuera de la demostración privada recibe la misma indisponibilidad permanente que el modo deshabilitado: no toca cuota ni proveedor.
    if (!this.servicios.interpretar || this.servicios.cuentaAdmitida?.(identidad.cuentaId) === false) {
      // Indisponibilidad permanente de esta composición (no transitoria): `motivo: deshabilitada`, como el detalle de `/salud`. La interfaz retira el panel.
      throw new ErrorAplicacion(503, 'ASISTENCIA_NO_DISPONIBLE', 'La asistencia no está habilitada en este servicio. Puede continuar con los filtros de búsqueda.',
        [{ motivo: 'deshabilitada' }]);
    }
    return propuesta(await this.servicios.interpretar.ejecutar(identidad.cuentaId, req.get('Idempotency-Key') ?? '', cuerpo, plazo));
  }

  @Post('confirmacion') @HttpCode(200)
  async confirmar(@Req() req: Request, @Body() cuerpo: EntradaConfirmacion007) {
    await autorizarAsistencia(this.usuarios, req.headers.authorization);
    return resultados(await this.servicios.confirmar.ejecutar(cuerpo));
  }
}
