import { Body, Controller, Get, Inject, Param, Patch, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { ActorDeAvisos, AvisosServicio } from '../aplicacion/avisos-servicio.js';

export const AVISOS_006 = Symbol('Servicio de avisos de 006');

/** La identidad la deja el guard del servidor en `identidad002`. Nunca se lee del cuerpo ni de parámetros: la cuenta de cada consulta es la de la sesión. */
interface PeticionConIdentidad extends Request { identidad002?: { cuentaId: string } }
function actorDe(req: PeticionConIdentidad): ActorDeAvisos {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
  if (!req.identidad002 || !token) throw new ErrorAplicacion(401, 'NO_AUTENTICADO', 'Debe autenticarse.');
  return { token, cuentaId: req.identidad002.cuentaId };
}

/** Tres operaciones de la 006. `GET /avisos/resumen` y `PATCH /avisos/:avisoId` no chocan: métodos distintos. */
@Controller('avisos')
export class AvisosController {
  constructor(@Inject(AVISOS_006) private readonly avisos: AvisosServicio) {}

  @Get() async listar(@Req() req: PeticionConIdentidad, @Res({ passthrough: true }) res: Response) {
    const consulta = res.locals['consulta002'] as { filtro?: string; limite?: number; cursor?: string };
    return this.avisos.listar(actorDe(req), consulta);
  }

  @Get('resumen') async resumir(@Req() req: PeticionConIdentidad) { return this.avisos.resumir(actorDe(req)); }

  @Patch(':avisoId') async marcarLeido(@Req() req: PeticionConIdentidad, @Param('avisoId') id: string, @Body() cuerpo: unknown, @Res() res: Response): Promise<void> {
    const r = await this.avisos.marcarLeido(actorDe(req), req.get('Idempotency-Key') ?? '', id, cuerpo);
    res.status(r.http).json(r.cuerpo);
  }
}
