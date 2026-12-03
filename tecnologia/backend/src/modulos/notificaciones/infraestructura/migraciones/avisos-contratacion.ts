import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000007 · Notificaciones (004, data-model.md §4). Aditiva: seis tipos nuevos de `avisos_negocio` para la contratación, la columna
 * `contratacion_id` y su clave lógica `tipo:contratacionId:cuentaId`. Los tres tipos de la 003 conservan su regla y su clave. Sigue siendo solo identificadores
 * y estado `REGISTRADO`: la entrega es de la 006. Reversible mientras no existan avisos de los tipos nuevos.
 */
export class AvisosContratacion1796000000007 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    DO $do$ DECLARE r record; BEGIN
      FOR r IN SELECT conname FROM pg_constraint WHERE conrelid = 'avisos_negocio'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) NOT LIKE '%REGISTRADO%' LOOP
        EXECUTE format('ALTER TABLE avisos_negocio DROP CONSTRAINT %I', r.conname);
      END LOOP;
    END $do$;
    ALTER TABLE avisos_negocio ADD COLUMN contratacion_id uuid;
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_tipo_dominio CHECK (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA',
      'SELECCION_RECIBIDA','CONTRATACION_CONFIRMADA','SELECCION_RECHAZADA','SELECCION_VENCIDA','SELECCION_RETIRADA','COTIZACION_NO_SELECCIONADA'));
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_forma_y_clave CHECK (
      (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') AND contratacion_id IS NULL
        AND ((tipo = 'SOLICITUD_CERRADA' AND version_trabajo IS NULL) OR (tipo <> 'SOLICITUD_CERRADA' AND version_trabajo IS NOT NULL AND version_trabajo >= 1))
        AND clave_logica = tipo || ':' || solicitud_id::text || ':' || COALESCE(version_trabajo::text, 'cierre') || ':' || cuenta_destinatario_id::text)
      OR
      (tipo NOT IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') AND contratacion_id IS NOT NULL AND version_trabajo IS NULL
        AND clave_logica = tipo || ':' || contratacion_id::text || ':' || cuenta_destinatario_id::text));
    CREATE INDEX avisos_negocio_por_contratacion ON avisos_negocio (contratacion_id) WHERE contratacion_id IS NOT NULL;`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DROP INDEX avisos_negocio_por_contratacion;
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_forma_y_clave;
    ALTER TABLE avisos_negocio DROP CONSTRAINT avisos_negocio_tipo_dominio;
    ALTER TABLE avisos_negocio DROP COLUMN contratacion_id;
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_tipo_check CHECK (tipo IN ('SOLICITUD_DIRIGIDA_PUBLICADA','SOLICITUD_CAMBIADA','SOLICITUD_CERRADA'));
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_version_check CHECK ((tipo = 'SOLICITUD_CERRADA' AND version_trabajo IS NULL) OR (tipo <> 'SOLICITUD_CERRADA' AND version_trabajo IS NOT NULL AND version_trabajo >= 1));
    ALTER TABLE avisos_negocio ADD CONSTRAINT avisos_negocio_clave_check CHECK (clave_logica = tipo || ':' || solicitud_id::text || ':' || COALESCE(version_trabajo::text, 'cierre') || ':' || cuenta_destinatario_id::text);`);
  }
}
