import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000008 · Contrataciones (005, data-model.md §1). Aditiva: admite los estados `CIERRE_SOLICITADO` y `FINALIZADA` con exactamente dos transiciones nuevas
 * (`CONFIRMADA → CIERRE_SOLICITADO` por el prestador y `CIERRE_SOLICITADO → FINALIZADA` por el cliente), reemplaza el disparador de protección para permitirlas sin
 * dejar cambiar ninguna columna de identidad ni de términos, y crea los índices que identifican las contrataciones con cierre solicitado (FR-511).
 * `EN_EJECUCION` sigue sin admitirse (010). `ux_contratacion_activa` ya cubre `CIERRE_SOLICITADO` y no cubre `FINALIZADA`: no cambia.
 * Reversible mientras no existan filas con los estados nuevos; nunca elimina datos.
 */
export class ContratacionesCierre1796000000008 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    ALTER TABLE contrataciones DROP CONSTRAINT contrataciones_estado_dominio;
    ALTER TABLE contrataciones ADD CONSTRAINT contrataciones_estado_dominio CHECK (estado IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA','CIERRE_SOLICITADO','FINALIZADA'));

    ALTER TABLE contrataciones_transiciones DROP CONSTRAINT contrataciones_transiciones_hacia;
    ALTER TABLE contrataciones_transiciones DROP CONSTRAINT contrataciones_transiciones_desde;
    ALTER TABLE contrataciones_transiciones ADD CONSTRAINT contrataciones_transiciones_hacia CHECK (hacia IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA','CIERRE_SOLICITADO','FINALIZADA'));
    ALTER TABLE contrataciones_transiciones ADD CONSTRAINT contrataciones_transiciones_desde CHECK (desde IS NULL OR desde IN ('EN_CONFIRMACION','CONFIRMADA','CIERRE_SOLICITADO'));
    ALTER TABLE contrataciones_transiciones ADD CONSTRAINT contrataciones_transiciones_par CHECK (
      (desde IS NULL AND hacia = 'EN_CONFIRMACION')
      OR (desde = 'EN_CONFIRMACION' AND hacia IN ('CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA'))
      OR (desde = 'CONFIRMADA' AND hacia = 'CIERRE_SOLICITADO' AND actor_rol = 'PRESTADOR')
      OR (desde = 'CIERRE_SOLICITADO' AND hacia = 'FINALIZADA' AND actor_rol = 'CLIENTE'));

    CREATE OR REPLACE FUNCTION contrataciones_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id OR NEW.cotizacion_id IS DISTINCT FROM OLD.cotizacion_id
         OR NEW.cliente_cuenta_id IS DISTINCT FROM OLD.cliente_cuenta_id OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id
         OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id OR NEW.fecha_limite IS DISTINCT FROM OLD.fecha_limite
         OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una contratación no cambia' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado IN ('RECHAZADA','VENCIDA','CANCELADA','FINALIZADA') THEN
        RAISE EXCEPTION 'Una contratación en estado terminal es de solo lectura' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'EN_CONFIRMACION' AND NEW.estado NOT IN ('CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA') THEN
        RAISE EXCEPTION 'Transición de contratación no válida' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'CONFIRMADA' AND NEW.estado <> 'CIERRE_SOLICITADO' THEN
        RAISE EXCEPTION 'Una contratación confirmada solo admite la solicitud de cierre' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'CIERRE_SOLICITADO' AND NEW.estado <> 'FINALIZADA' THEN
        RAISE EXCEPTION 'Una contratación con cierre solicitado solo admite la finalización' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado IN ('CONFIRMADA','CIERRE_SOLICITADO') AND NEW.causa IS DISTINCT FROM OLD.causa THEN
        RAISE EXCEPTION 'La causa de una contratación no cambia' USING ERRCODE = '23514';
      END IF;
      IF NEW.version <= OLD.version THEN
        RAISE EXCEPTION 'La versión de una contratación crece con cada transición' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;

    CREATE INDEX contrataciones_cierre_pendiente ON contrataciones (actualizada_en, id) WHERE estado = 'CIERRE_SOLICITADO';
    CREATE INDEX contrataciones_transiciones_por_hacia ON contrataciones_transiciones (hacia, creada_en, contratacion_id);`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DO $do$ BEGIN
      IF EXISTS (SELECT 1 FROM contrataciones WHERE estado IN ('CIERRE_SOLICITADO','FINALIZADA'))
         OR EXISTS (SELECT 1 FROM contrataciones_transiciones WHERE hacia IN ('CIERRE_SOLICITADO','FINALIZADA')) THEN
        RAISE EXCEPTION 'Existen contrataciones con cierre solicitado o finalizadas: no se revierte la migración 1796000000008';
      END IF;
    END $do$;
    DROP INDEX contrataciones_transiciones_por_hacia;
    DROP INDEX contrataciones_cierre_pendiente;
    CREATE OR REPLACE FUNCTION contrataciones_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id OR NEW.cotizacion_id IS DISTINCT FROM OLD.cotizacion_id
         OR NEW.cliente_cuenta_id IS DISTINCT FROM OLD.cliente_cuenta_id OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id
         OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id OR NEW.fecha_limite IS DISTINCT FROM OLD.fecha_limite
         OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una contratación no cambia' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado <> 'EN_CONFIRMACION' THEN
        RAISE EXCEPTION 'Una contratación en estado terminal es de solo lectura' USING ERRCODE = '23514';
      END IF;
      IF NEW.estado NOT IN ('CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA') THEN
        RAISE EXCEPTION 'Transición de contratación no válida' USING ERRCODE = '23514';
      END IF;
      IF NEW.version <= OLD.version THEN
        RAISE EXCEPTION 'La versión de una contratación crece con cada transición' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    ALTER TABLE contrataciones_transiciones DROP CONSTRAINT contrataciones_transiciones_par;
    ALTER TABLE contrataciones_transiciones DROP CONSTRAINT contrataciones_transiciones_desde;
    ALTER TABLE contrataciones_transiciones DROP CONSTRAINT contrataciones_transiciones_hacia;
    ALTER TABLE contrataciones_transiciones ADD CONSTRAINT contrataciones_transiciones_hacia CHECK (hacia IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA'));
    ALTER TABLE contrataciones_transiciones ADD CONSTRAINT contrataciones_transiciones_desde CHECK (desde IS NULL OR desde = 'EN_CONFIRMACION');
    ALTER TABLE contrataciones DROP CONSTRAINT contrataciones_estado_dominio;
    ALTER TABLE contrataciones ADD CONSTRAINT contrataciones_estado_dominio CHECK (estado IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA'));`);
  }
}
