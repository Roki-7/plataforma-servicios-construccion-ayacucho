import { Body, Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { ActorContrataciones, ContratacionesServicio, EleccionDeCotizacion, FiltroDeContrataciones, RespuestaDeContratacion } from '../aplicacion/contrataciones.js';
import type { IdentidadDeContratante } from '../aplicacion/puertos/entorno.js';

export const CONTRATACIONES_004 = Symbol('Servicio de contrataciones de 004');

/** La identidad la deja el guard del servidor en `identidad002`. Nunca se lee del cuerpo ni de parámetros. */
interface PeticionConIdentidad extends Request { identidad002?: IdentidadDeContratante }

function actorDe(req: PeticionConIdentidad): ActorContrataciones {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
  if (!req.identidad002 || !token) throw new ErrorAplicacion(401, 'NO_AUTENTICADO', 'Debe autenticarse.');
  return { token, identidad: req.identidad002 };
}
const claveDe = (req: PeticionConIdentidad) => req.get('Idempotency-Key') ?? '';

/**
 * Siete operaciones de la 004. La ruta literal `aceptaciones` se declara antes que `:contratacionId`; la aplicación lo verifica al arrancar (`verificarRouter`).
 * El guard y `configurarApi` validan origen, idempotencia, límite de cuerpo y esquema antes de que los casos de uso comprueben perfil y titularidad.
 */
@Controller('contrataciones')
export class ContratacionesController {
  constructor(@Inject(CONTRATACIONES_004) private readonly contrataciones: ContratacionesServicio) {}

  @Post('aceptaciones') async elegir(@Req() req: PeticionConIdentidad, @Body() cuerpo: EleccionDeCotizacion, @Res() res: Response): Promise<void> {
    const r = await this.contrataciones.elegir(actorDe(req), claveDe(req), cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Get() async listar(@Req() req: PeticionConIdentidad, @Res({ passthrough: true }) res: Response) {
    return this.contrataciones.listar(actorDe(req), res.locals['consulta002'] as FiltroDeContrataciones);
  }

  @Get(':contratacionId') async obtener(@Req() req: PeticionConIdentidad, @Param('contratacionId') contratacionId: string) {
    return this.contrataciones.obtener(actorDe(req), contratacionId);
  }

  @Get(':contratacionId/historial') async historial(@Req() req: PeticionConIdentidad, @Param('contratacionId') contratacionId: string, @Res({ passthrough: true }) res: Response) {
    const { pagina, tamano } = res.locals['consulta002'] as { pagina?: number; tamano?: number };
    return this.contrataciones.historial(actorDe(req), contratacionId, pagina, tamano);
  }

  @Post(':contratacionId/confirmacion') async confirmar(@Req() req: PeticionConIdentidad, @Param('contratacionId') contratacionId: string, @Body() cuerpo: RespuestaDeContratacion, @Res() res: Response): Promise<void> {
    const r = await this.contrataciones.confirmar(actorDe(req), claveDe(req), contratacionId, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Post(':contratacionId/rechazo') async rechazar(@Req() req: PeticionConIdentidad, @Param('contratacionId') contratacionId: string, @Body() cuerpo: RespuestaDeContratacion, @Res() res: Response): Promise<void> {
    const r = await this.contrataciones.rechazar(actorDe(req), claveDe(req), contratacionId, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Post(':contratacionId/retiro') async retirar(@Req() req: PeticionConIdentidad, @Param('contratacionId') contratacionId: string, @Body() cuerpo: RespuestaDeContratacion, @Res() res: Response): Promise<void> {
    const r = await this.contrataciones.retirar(actorDe(req), claveDe(req), contratacionId, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }
}
