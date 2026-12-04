import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000012 · Notificaciones (006, data-model.md §1). Aditiva: lectura y entrega por correo de los avisos de negocio en la tabla que ya los registra.
 * No toca `estado` (siempre `REGISTRADO`) ni `avisos_pendientes` (001). Las filas existentes quedan `NO_APLICA` y no leídas: se ven en la bandeja y no se envían (D7).
 * Ninguna columna guarda una dirección de correo, un asunto ni un cuerpo. Reversible mientras no existan datos de lectura o de entrega.
 */
export class AvisosEntrega1796000000012 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    ALTER TABLE avisos_negocio
      ADD COLUMN leido_en timestamptz,
      ADD COLUMN entrega_correo text NOT NULL DEFAULT 'NO_APLICA',
      ADD COLUMN prioridad smallint NOT NULL DEFAULT 0,
      ADD COLUMN intentos_entrega smallint NOT NULL DEFAULT 0,
      ADD COLUMN proximo_intento_en timestamptz,
      ADD COLUMN lease_hasta timestamptz,
      ADD COLUMN enviado_en timestamptz,
      ADD COLUMN recuperaciones smallint NOT NULL DEFAULT 0,
      ADD COLUMN motivo_entrega text;
    ALTER TABLE avisos_negocio
      ADD CONSTRAINT avisos_negocio_entrega_dominio CHECK (
        entrega_correo IN ('NO_APLICA','PENDIENTE','ENVIANDO','ENVIADO','FALLIDO','OMITIDO')
        AND intentos_entrega BETWEEN 0 AND 8 AND prioridad IN (0, 1)
        AND (motivo_entrega IS NULL OR motivo_entrega IN ('SMTP_NO_DISPONIBLE','ENTREGA_NO_CONFIRMADA','SIN_CORREO','PLAZO_VENCIDO'))),
      ADD CONSTRAINT avisos_negocio_recuperaciones CHECK (recuperaciones BETWEEN 0 AND 10),
      ADD CONSTRAINT avisos_negocio_entrega_coherente CHECK (
        (entrega_correo = 'NO_APLICA' AND intentos_entrega = 0 AND proximo_intento_en IS NULL AND lease_hasta IS NULL AND enviado_en IS NULL AND motivo_entrega IS NULL)
        OR (entrega_correo = 'PENDIENTE' AND proximo_intento_en IS NOT NULL AND lease_hasta IS NULL AND enviado_en IS NULL)
        OR (entrega_correo = 'ENVIANDO' AND lease_hasta IS NOT NULL AND intentos_entrega >= 1 AND enviado_en IS NULL)
        OR (entrega_correo = 'ENVIADO' AND enviado_en IS NOT NULL AND lease_hasta IS NULL AND motivo_entrega IS NULL)
        OR (entrega_correo = 'FALLIDO' AND motivo_entrega IS NOT NULL AND lease_hasta IS NULL AND enviado_en IS NULL)
        OR (entrega_correo = 'OMITIDO' AND motivo_entrega IN ('SIN_CORREO','PLAZO_VENCIDO') AND lease_hasta IS NULL AND enviado_en IS NULL)),
      ADD CONSTRAINT avisos_negocio_prioridad_tipo CHECK (prioridad = 0 OR tipo = 'SELECCION_RECIBIDA'),
      ADD CONSTRAINT avisos_negocio_sin_correo_tipo CHECK (tipo NOT IN ('SOLICITUD_CAMBIADA','SOLICITUD_CERRADA') OR entrega_correo = 'NO_APLICA');

    CREATE INDEX avisos_negocio_no_leidos ON avisos_negocio (cuenta_destinatario_id, creado_en DESC, id DESC) WHERE leido_en IS NULL;
    CREATE INDEX avisos_negocio_entrega_pendiente ON avisos_negocio (prioridad DESC, proximo_intento_en, id) WHERE entrega_correo IN ('PENDIENTE','ENVIANDO');
    CREATE INDEX avisos_negocio_prioritarios ON avisos_negocio (cuenta_destinatario_id, contratacion_id) WHERE tipo = 'SELECCION_RECIBIDA';
    CREATE INDEX avisos_negocio_fallidos_recuperables ON avisos_negocio (prioridad DESC, creado_en, id)
      WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN ('SMTP_NO_DISPONIBLE','ENTREGA_NO_CONFIRMADA');

    CREATE FUNCTION avisos_negocio_proteger() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Los avisos no se eliminan' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.cuenta_destinatario_id IS DISTINCT FROM OLD.cuenta_destinatario_id OR NEW.tipo IS DISTINCT FROM OLD.tipo
        OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id OR NEW.version_trabajo IS DISTINCT FROM OLD.version_trabajo OR NEW.clave_logica IS DISTINCT FROM OLD.clave_logica
        OR NEW.estado IS DISTINCT FROM OLD.estado OR NEW.creado_en IS DISTINCT FROM OLD.creado_en OR NEW.contratacion_id IS DISTINCT FROM OLD.contratacion_id
        OR NEW.observacion_id IS DISTINCT FROM OLD.observacion_id OR NEW.prioridad IS DISTINCT FROM OLD.prioridad THEN
        RAISE EXCEPTION 'La identidad de un aviso no cambia' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF OLD.leido_en IS NOT NULL AND NEW.leido_en IS DISTINCT FROM OLD.leido_en THEN
        RAISE EXCEPTION 'La lectura de un aviso no se revierte' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF NEW.recuperaciones < OLD.recuperaciones THEN
        RAISE EXCEPTION 'Las recuperaciones no disminuyen' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF NEW.entrega_correo IS DISTINCT FROM OLD.entrega_correo AND NOT (
        (OLD.entrega_correo = 'PENDIENTE' AND NEW.entrega_correo IN ('ENVIANDO','OMITIDO'))
        OR (OLD.entrega_correo = 'ENVIANDO' AND NEW.entrega_correo IN ('ENVIADO','PENDIENTE','FALLIDO','OMITIDO'))
        OR (OLD.entrega_correo = 'FALLIDO' AND NEW.entrega_correo = 'PENDIENTE' AND NEW.intentos_entrega IN (0, 7)))
      THEN
        RAISE EXCEPTION 'Transición de entrega no permitida' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF NEW.entrega_correo = OLD.entrega_correo AND NEW.intentos_entrega < OLD.intentos_entrega THEN
        RAISE EXCEPTION 'Los intentos de entrega no disminuyen' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      IF NEW.entrega_correo IS DISTINCT FROM OLD.entrega_correo AND NEW.intentos_entrega < OLD.intentos_entrega AND NOT (OLD.entrega_correo = 'FALLIDO' AND NEW.entrega_correo = 'PENDIENTE') THEN
        RAISE EXCEPTION 'Los intentos de entrega no disminuyen' USING ERRCODE = '23514', CONSTRAINT = 'avisos_negocio_proteger';
      END IF;
      RETURN NEW;
    END $fn$;
    CREATE TRIGGER avisos_negocio_proteger BEFORE UPDATE OR DELETE ON avisos_negocio FOR EACH ROW EXECUTE FUNCTION avisos_negocio_proteger();`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DO $do$ BEGIN
      IF EXISTS (SELECT 1 FROM avisos_negocio WHERE leido_en IS NOT NULL OR entrega_correo <> 'NO_APLICA') THEN
        RAISE EXCEPTION 'Existen avisos leídos o con entrega registrada: no se revierte la migración 1796000000012';
      END IF;
    END $do$;
    DROP TRIGGER avisos_negocio_proteger ON avisos_negocio;
    DROP FUNCTION avisos_negocio_proteger();
    DROP INDEX avisos_negocio_fallidos_recuperables;
    DROP INDEX avisos_negocio_prioritarios;
    DROP INDEX avisos_negocio_entrega_pendiente;
    DROP INDEX avisos_negocio_no_leidos;
    ALTER TABLE avisos_negocio
      DROP CONSTRAINT avisos_negocio_sin_correo_tipo, DROP CONSTRAINT avisos_negocio_prioridad_tipo, DROP CONSTRAINT avisos_negocio_entrega_coherente,
      DROP CONSTRAINT avisos_negocio_recuperaciones, DROP CONSTRAINT avisos_negocio_entrega_dominio;
    ALTER TABLE avisos_negocio
      DROP COLUMN motivo_entrega, DROP COLUMN recuperaciones, DROP COLUMN enviado_en, DROP COLUMN lease_hasta, DROP COLUMN proximo_intento_en,
      DROP COLUMN intentos_entrega, DROP COLUMN prioridad, DROP COLUMN entrega_correo, DROP COLUMN leido_en;`);
  }
}
