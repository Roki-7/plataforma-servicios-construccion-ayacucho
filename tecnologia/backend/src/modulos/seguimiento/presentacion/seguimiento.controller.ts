import { Body, Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { ActorSeguimiento, NuevaObservacionEntrada, RespuestaAObservacion, SeguimientoServicio, VersionDeContratacion, VersionDeObservacion } from '../aplicacion/seguimiento.js';
import type { IdentidadDeSeguimiento } from '../aplicacion/puertos/entorno.js';

export const SEGUIMIENTO_005 = Symbol('Servicio de seguimiento de 005');

/** La identidad la deja el guard del servidor en `identidad002`. Nunca se lee del cuerpo ni de parámetros. */
interface PeticionConIdentidad extends Request { identidad002?: IdentidadDeSeguimiento }

function actorDe(req: PeticionConIdentidad): ActorSeguimiento {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
  if (!req.identidad002 || !token) throw new ErrorAplicacion(401, 'NO_AUTENTICADO', 'Debe autenticarse.');
  return { token, identidad: req.identidad002 };
}
const claveDe = (req: PeticionConIdentidad) => req.get('Idempotency-Key') ?? '';

/**
 * Seis operaciones de la 005 bajo `/contrataciones/:contratacionId`. No chocan con las rutas de la 004 (`aceptaciones`, `confirmacion`, `rechazo`, `retiro`, `historial`): son
 * subrutas distintas. El guard y `configurarApi` validan origen, idempotencia, límite de cuerpo y esquema antes de que los casos de uso comprueben participación y papel.
 */
@Controller('contrataciones')
export class SeguimientoController {
  constructor(@Inject(SEGUIMIENTO_005) private readonly seguimiento: SeguimientoServicio) {}

  @Post(':contratacionId/cierre') async solicitarCierre(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Body() cuerpo: VersionDeContratacion, @Res() res: Response): Promise<void> {
    const r = await this.seguimiento.solicitarCierre(actorDe(req), claveDe(req), id, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Post(':contratacionId/conformidad') async darConformidad(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Body() cuerpo: VersionDeContratacion, @Res() res: Response): Promise<void> {
    const r = await this.seguimiento.darConformidad(actorDe(req), claveDe(req), id, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Post(':contratacionId/observaciones') async registrar(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Body() cuerpo: NuevaObservacionEntrada, @Res() res: Response): Promise<void> {
    const r = await this.seguimiento.registrarObservacion(actorDe(req), claveDe(req), id, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Get(':contratacionId/observaciones') async consultar(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Res({ passthrough: true }) res: Response) {
    const { pagina, tamano } = res.locals['consulta002'] as { pagina?: number; tamano?: number };
    return this.seguimiento.consultar(actorDe(req), id, pagina, tamano);
  }

  @Post(':contratacionId/observaciones/:observacionId/respuesta') async atender(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Param('observacionId') observacionId: string,
    @Body() cuerpo: RespuestaAObservacion, @Res() res: Response): Promise<void> {
    const r = await this.seguimiento.atenderObservacion(actorDe(req), claveDe(req), id, observacionId, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }

  @Post(':contratacionId/observaciones/:observacionId/resolucion') async resolver(@Req() req: PeticionConIdentidad, @Param('contratacionId') id: string, @Param('observacionId') observacionId: string,
    @Body() cuerpo: VersionDeObservacion, @Res() res: Response): Promise<void> {
    const r = await this.seguimiento.resolverObservacion(actorDe(req), claveDe(req), id, observacionId, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }
}
