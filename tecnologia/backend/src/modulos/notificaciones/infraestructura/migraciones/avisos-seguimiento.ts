import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000010 · Notificaciones (005, data-model.md §3). Aditiva: cuatro tipos nuevos de `avisos_negocio` para el seguimiento (`CIERRE_SOLICITADO` y
 * `CONTRATACION_FINALIZADA`, con la clave lógica `tipo:contratacionId:cuentaId` de la 004; `OBSERVACION_REGISTRADA` y `OBSERVACION_ATENDIDA`, con la clave
 * `tipo:observacionId:cuentaId`) y la columna `observacion_id`. Los tipos de la 003 y de la 004 conservan su regla y su clave. Solo identificadores y estado
 * `REGISTRADO`: la entrega es de la 006. Reversible mientras no existan avisos de los tipos nuevos.
 */
export class AvisosSeguimiento1796000000010 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_forma_y_clave;
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_tipo_dominio;
    ALTER TABLE avisos_negocio ADD COLUMN observacion_id uuid;
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_tipo_dominio CHECK (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA',
      'SELECCION_RECIBIDA','CONTRATACION_CONFIRMADA','SELECCION_RECHAZADA','SELECCION_VENCIDA','SELECCION_RETIRADA','COTIZACION_NO_SELECCIONADA',
      'CIERRE_SOLICITADO','CONTRATACION_FINALIZADA','OBSERVACION_REGISTRADA','OBSERVACION_ATENDIDA'));
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_forma_y_clave CHECK (
      (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') AND contratacion_id IS NULL AND observacion_id IS NULL
        AND ((tipo = 'SOLICITUD_CERRADA' AND version_trabajo IS NULL) OR (tipo <> 'SOLICITUD_CERRADA' AND version_trabajo IS NOT NULL AND version_trabajo >= 1))
        AND clave_logica = tipo || ':' || solicitud_id::text || ':' || COALESCE(version_trabajo::text, 'cierre') || ':' || cuenta_destinatario_id::text)
      OR
      (tipo IN ('SELECCION_RECIBIDA','CONTRATACION_CONFIRMADA','SELECCION_RECHAZADA','SELECCION_VENCIDA','SELECCION_RETIRADA','COTIZACION_NO_SELECCIONADA','CIERRE_SOLICITADO','CONTRATACION_FINALIZADA')
        AND contratacion_id IS NOT NULL AND observacion_id IS NULL AND version_trabajo IS NULL
        AND clave_logica = tipo || ':' || contratacion_id::text || ':' || cuenta_destinatario_id::text)
      OR
      (tipo IN ('OBSERVACION_REGISTRADA','OBSERVACION_ATENDIDA') AND contratacion_id IS NOT NULL AND observacion_id IS NOT NULL AND version_trabajo IS NULL
        AND clave_logica = tipo || ':' || observacion_id::text || ':' || cuenta_destinatario_id::text));
    CREATE INDEX avisos_negocio_por_observacion ON avisos_negocio (observacion_id) WHERE observacion_id IS NOT NULL;`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DO $do$ BEGIN
      IF EXISTS (SELECT 1 FROM avisos_negocio WHERE tipo IN ('CIERRE_SOLICITADO','CONTRATACION_FINALIZADA','OBSERVACION_REGISTRADA','OBSERVACION_ATENDIDA')) THEN
        RAISE EXCEPTION 'Existen avisos de seguimiento: no se revierte la migración 1796000000010';
      END IF;
    END $do$;
    DROP INDEX avisos_negocio_por_observacion;
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_forma_y_clave;
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_tipo_dominio;
    ALTER TABLE avisos_negocio DROP COLUMN observacion_id;
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_tipo_dominio CHECK (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA',
      'SELECCION_RECIBIDA','CONTRATACION_CONFIRMADA','SELECCION_RECHAZADA','SELECCION_VENCIDA','SELECCION_RETIRADA','COTIZACION_NO_SELECCIONADA'));
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_forma_y_clave CHECK (
      (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') AND contratacion_id IS NULL
        AND ((tipo = 'SOLICITUD_CERRADA' AND version_trabajo IS NULL) OR (tipo <> 'SOLICITUD_CERRADA' AND version_trabajo IS NOT NULL AND version_trabajo >= 1))
        AND clave_logica = tipo || ':' || solicitud_id::text || ':' || COALESCE(version_trabajo::text, 'cierre') || ':' || cuenta_destinatario_id::text)
      OR
      (tipo NOT IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') AND contratacion_id IS NOT NULL AND version_trabajo IS NULL
        AND clave_logica = tipo || ':' || contratacion_id::text || ':' || cuenta_destinatario_id::text));`);
  }
}
