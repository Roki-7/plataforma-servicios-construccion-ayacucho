import type { Provider, Type } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { UnidadDeTrabajoPostgres } from '../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { ClasificacionesEfectivas, RevisionDeOferta } from '../modulos/catalogo/api-publica.js';
import { ConfirmarBusquedaAsistida } from '../modulos/catalogo/aplicacion/confirmar-busqueda-asistida.js';
import { InterpretarBusqueda } from '../modulos/catalogo/aplicacion/interpretar-busqueda.js';
import { ResolverClasificacionesAsistidas } from '../modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { AdmisionAsistenciaPostgres } from '../modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { CatalogoVigentePostgres } from '../modulos/catalogo/infraestructura/persistencia/catalogo-vigente-007.js';
import { iniciarRetencionPeriodica007, RetencionAsistencia007 } from '../modulos/catalogo/infraestructura/persistencia/retencion-asistencia-007.js';
import { ConsultasPublicasPostgres } from '../modulos/catalogo/infraestructura/persistencia/consultas-publicas.js';
import { MetricasAsistenciaEnMemoria } from '../modulos/catalogo/infraestructura/metricas-asistencia-007.js';
import { evaluarPrivacidad } from '../modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { ASISTENCIA_007, BusquedasAsistidasController, USUARIOS_ASISTENCIA_007, type ServiciosAsistencia007 } from '../modulos/catalogo/presentacion/busquedas-asistidas.controller.js';
import { CLASIFICACIONES_EFECTIVAS_002, REVISION_OFERTA_002, UNIDAD_DE_TRABAJO_002, USUARIOS_ACCESO_002 } from './app.module.js';
import { AdmisionRestringida007, cuentaAdmitida007 } from './asistencia-gemini-privada-007.js';
import type { ConfiguracionAsistencia007 } from './configuracion-asistencia-007.js';
import type { RegistroPersistencia002 } from './persistencia.js';

/**
 * Intérprete y admisión duradera de la 007. En modo deshabilitado no hay intérprete ni se toca la cuota. El adaptador real solo se conecta en la
 * demostración privada (`gemini-demo-privada`), con la admisión restringida a sus cuentas permitidas; el modo público `gemini` no es seleccionable.
 */
export function conectarAsistencia007(config: ConfiguracionAsistencia007, uow: UnidadDeTrabajoPostgres, llave: Buffer) {
  if (config.modo === 'deshabilitada') return undefined;
  const duradera = new AdmisionAsistenciaPostgres(uow, config.demostracion, llave, config.limites);
  return {
    interprete: config.interprete,
    admision: config.modo === 'gemini-demo-privada' ? new AdmisionRestringida007(duradera, config.cuentasPermitidas) : duradera,
  };
}

/**
 * Retención periódica de los datos de la asistencia (T054, D4) en la composición `oferta-007`. Corre en cualquier modo, también deshabilitado, porque los datos
 * de una etapa anterior deben caducar igual. Sin la migración de retención no hace nada. Solo escribe conteos.
 */
export function iniciarRetencion007(db: DataSource, escribir: (linea: string) => void = linea => process.stdout.write(linea)): () => Promise<void> {
  return iniciarRetencionPeriodica007(new RetencionAsistencia007(db), undefined, conteos => escribir(`Retención periódica 007: ${JSON.stringify(conteos)}\n`), () => db.isInitialized);
}

/** Las dos operaciones de la 007. Con las 74 de la composición de la 006 forman las 76 de `oferta-007`. */
export const operacionesAsistencia007 = ['interpretarBusqueda007', 'confirmarBusqueda007'] as const;

/**
 * Registro explícito de la 007. Las dos operaciones se registran siempre en `oferta-007`; con la asistencia deshabilitada (valor seguro) la interpretación
 * responde 503 sin tocar cuota ni proveedor y la confirmación sigue disponible. La migración de la 007 es optativa (`aplicarMigracion007`) y no forma
 * parte de `db:migrate:003`: las composiciones 001–006 arrancan sin ella.
 */
export function registroOferta007(asistencia: ConfiguracionAsistencia007, llave: Buffer, registrar?: (linea: string) => void): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly persistencia: readonly RegistroPersistencia002[]; readonly operaciones: readonly string[];
} {
  const proveedores: Provider[] = [
    { provide: USUARIOS_ASISTENCIA_007, useExisting: USUARIOS_ACCESO_002 },
    { provide: ASISTENCIA_007, inject: [UNIDAD_DE_TRABAJO_002, REVISION_OFERTA_002, CLASIFICACIONES_EFECTIVAS_002],
      useFactory: (uow: UnidadDeTrabajoPostgres, revision: RevisionDeOferta, clasificaciones: ClasificacionesEfectivas): ServiciosAsistencia007 => {
        const catalogo = new CatalogoVigentePostgres(uow);
        const resolver = new ResolverClasificacionesAsistidas(catalogo);
        const confirmar = new ConfirmarBusquedaAsistida({ uow, revision, clasificaciones, consultas: new ConsultasPublicasPostgres(uow) });
        const conectada = conectarAsistencia007(asistencia, uow, llave);
        // Métricas seguras (T034) hacia el mismo colector de eventos de petición, si existe.
        const metricas = new MetricasAsistenciaEnMemoria(registrar);
        // Vocabulario cerrado del catálogo vigente (decisión I-4, opción A).
        return { confirmar, cuentaAdmitida: (cuentaId: string) => cuentaAdmitida007(asistencia, cuentaId),
          ...(conectada ? { interpretar: new InterpretarBusqueda({ ...conectada, resolver, privacidad: evaluarPrivacidad, metricas, vocabulario: catalogo }) } : {}) };
      } },
  ];
  return { controladores: [BusquedasAsistidasController], proveedores, persistencia: [], operaciones: operacionesAsistencia007 };
}
