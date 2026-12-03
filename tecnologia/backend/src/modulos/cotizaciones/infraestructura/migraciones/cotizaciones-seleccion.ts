import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000006 · Cotizaciones (004, data-model.md §4). Aditiva: estados `SELECCIONADA` y `NO_SELECCIONADA`, columna `seleccion_pendiente` y disparadores
 * ampliados. `SELECCIONADA`, `NO_SELECCIONADA` y `RETIRADA` son terminales. Las nuevas versiones de una cotización bloqueada (selección pendiente o estado
 * terminal) se rechazan también aquí, como defensa de la guarda de la aplicación. Reversible mientras no existan filas con los estados nuevos.
 */
export class CotizacionesSeleccion1796000000006 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    ALTER TABLE cotizaciones ADD COLUMN seleccion_pendiente boolean NOT NULL DEFAULT false;
    ALTER TABLE cotizaciones DROP CONSTRAINT cotizaciones_estado_dominio;
    ALTER TABLE cotizaciones ADD CONSTRAINT cotizaciones_estado_dominio CHECK (estado IN ('ACTIVA','RETIRADA','SELECCIONADA','NO_SELECCIONADA'));
    ALTER TABLE cotizaciones ADD CONSTRAINT cotizaciones_seleccion_coherente CHECK (NOT seleccion_pendiente OR estado = 'ACTIVA');

    CREATE OR REPLACE FUNCTION cotizaciones_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF OLD.estado IN ('RETIRADA','SELECCIONADA','NO_SELECCIONADA') THEN
        RAISE EXCEPTION 'Una cotización retirada, seleccionada o no seleccionada es de solo lectura' USING ERRCODE = '23514';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id
         OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una cotización no cambia' USING ERRCODE = '23514';
      END IF;
      IF NEW.version < OLD.version OR NEW.version_actual < OLD.version_actual THEN
        RAISE EXCEPTION 'Las versiones de una cotización no retroceden' USING ERRCODE = '23514';
      END IF;
      IF OLD.seleccion_pendiente AND NEW.estado = 'RETIRADA' THEN
        RAISE EXCEPTION 'Una cotización con selección pendiente no se retira' USING ERRCODE = '23514';
      END IF;
      IF OLD.seleccion_pendiente AND NEW.estado = 'ACTIVA' AND NEW.seleccion_pendiente AND (NEW.version <> OLD.version OR NEW.version_actual <> OLD.version_actual) THEN
        RAISE EXCEPTION 'Una cotización con selección pendiente no se modifica' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;

    CREATE OR REPLACE FUNCTION cotizaciones_versiones_consecutiva() RETURNS trigger LANGUAGE plpgsql AS $fn$
    DECLARE
      bloqueada boolean;
    BEGIN
      IF NEW.numero <> COALESCE((SELECT max(numero) FROM cotizaciones_versiones WHERE cotizacion_id = NEW.cotizacion_id), 0) + 1 THEN
        RAISE EXCEPTION 'Las versiones de una cotización son consecutivas desde 1' USING ERRCODE = '23514';
      END IF;
      SELECT (seleccion_pendiente OR estado <> 'ACTIVA') INTO bloqueada FROM cotizaciones WHERE id = NEW.cotizacion_id;
      IF NEW.numero > 1 AND COALESCE(bloqueada, false) THEN
        RAISE EXCEPTION 'Una cotización bloqueada no admite versiones nuevas' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    CREATE OR REPLACE FUNCTION cotizaciones_versiones_consecutiva() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.numero <> COALESCE((SELECT max(numero) FROM cotizaciones_versiones WHERE cotizacion_id = NEW.cotizacion_id), 0) + 1 THEN
        RAISE EXCEPTION 'Las versiones de una cotización son consecutivas desde 1' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    CREATE OR REPLACE FUNCTION cotizaciones_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF OLD.estado = 'RETIRADA' THEN
        RAISE EXCEPTION 'Una cotización retirada es de solo lectura' USING ERRCODE = '23514';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.solicitud_id IS DISTINCT FROM OLD.solicitud_id OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id
         OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una cotización no cambia' USING ERRCODE = '23514';
      END IF;
      IF NEW.version < OLD.version OR NEW.version_actual < OLD.version_actual THEN
        RAISE EXCEPTION 'Las versiones de una cotización no retroceden' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    ALTER TABLE cotizaciones DROP CONSTRAINT cotizaciones_seleccion_coherente;
    ALTER TABLE cotizaciones DROP CONSTRAINT cotizaciones_estado_dominio;
    ALTER TABLE cotizaciones ADD CONSTRAINT cotizaciones_estado_dominio CHECK (estado IN ('ACTIVA','RETIRADA'));
    ALTER TABLE cotizaciones DROP COLUMN seleccion_pendiente;`);
  }
}
