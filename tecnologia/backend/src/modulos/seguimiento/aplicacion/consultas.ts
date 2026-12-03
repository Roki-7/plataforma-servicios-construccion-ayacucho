import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { recursoNoDisponible } from '../dominio/errores.js';
import { NucleoSeguimiento, rolDe, type ActorSeguimiento } from './nucleo.js';
import { vistaDeSeguimiento } from './vistas.js';

/**
 * `GET /contrataciones/{id}/observaciones` (HU19, FR-526, SC-509). Solo para los participantes: un ajeno o una contratación inexistente responden 404 sin distinguirse. Un número
 * fijo de sentencias, sin consultas por elemento. Nunca incluye cuentas, correos ni teléfonos.
 */
export class Consultas extends NucleoSeguimiento {
  async seguimiento(actor: ActorSeguimiento, idEntrada: string, pagina = 1, tamano = 20): Promise<ValorJson> {
    const cuentaId = await this.revalidar(actor);
    const contratacionId = uuidEnMinusculas(idEntrada);
    const contratacion = await this.d.contrataciones.referencia(contratacionId);
    const rol = contratacion ? rolDe(contratacion, cuentaId) : null;
    if (!contratacion || !rol) throw recursoNoDisponible();
    const [conteo, pagina_, cierreSolicitadoEn, finalizadaEn] = await Promise.all([
      this.d.repositorio.conteo(contratacionId),
      this.d.repositorio.listar(contratacionId, pagina, tamano),
      this.d.contrataciones.fechaDeTransicion(contratacionId, 'CIERRE_SOLICITADO'),
      this.d.contrataciones.fechaDeTransicion(contratacionId, 'FINALIZADA'),
    ]);
    return vistaDeSeguimiento({ contratacion, rol, conteo, cierreSolicitadoEn, finalizadaEn, observaciones: pagina_.elementos, pagina, tamano, limiteDeAbiertas: this.limiteDeAbiertas });
  }
}
