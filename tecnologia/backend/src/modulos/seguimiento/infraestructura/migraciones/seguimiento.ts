import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000011 · Seguimiento (005, data-model.md §4). Crea `seguimiento_observaciones`, la única tabla de la funcionalidad: cada fila conserva el texto original,
 * su autor y su fecha, la atención del prestador y la resolución del cliente (o de la conformidad), escritos una sola vez y sin borrado. Sin claves foráneas hacia otros
 * módulos: el disparador de inserción comprueba que la contratación exista y esté en `CIERRE_SOLICITADO` (defensa en profundidad del control de la aplicación, que opera
 * bajo el bloqueo de la contratación). Los nombres `seguimiento_observaciones_*` son contrato: el dominio los usa para traducir 23505. Reversible solo con la tabla vacía.
 */
export class Seguimiento1796000000011 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    CREATE TABLE seguimiento_observaciones (
      id uuid PRIMARY KEY,
      contratacion_id uuid NOT NULL,
      numero integer NOT NULL,
      autor_cuenta_id uuid NOT NULL,
      texto text NOT NULL,
      estado text NOT NULL DEFAULT 'ABIERTA',
      respuesta text,
      respondida_en timestamptz,
      respondida_por_cuenta_id uuid,
      resolucion text,
      resuelta_en timestamptz,
      resuelta_por_cuenta_id uuid,
      version integer NOT NULL DEFAULT 1,
      creada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      actualizada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      CONSTRAINT seguimiento_observaciones_numero_unico UNIQUE (contratacion_id, numero),
      CONSTRAINT seguimiento_observaciones_numero CHECK (numero >= 1),
      CONSTRAINT seguimiento_observaciones_estado CHECK (estado IN ('ABIERTA','ATENDIDA','RESUELTA')),
      CONSTRAINT seguimiento_observaciones_resolucion_dominio CHECK (resolucion IS NULL OR resolucion IN ('CLIENTE','CONFORMIDAD')),
      CONSTRAINT seguimiento_observaciones_texto CHECK (texto = btrim(texto) AND char_length(texto) BETWEEN 10 AND 1000 AND texto !~ '[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]'),
      CONSTRAINT seguimiento_observaciones_respuesta CHECK (respuesta IS NULL OR (respuesta = btrim(respuesta) AND char_length(respuesta) BETWEEN 10 AND 1000 AND respuesta !~ '[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]')),
      CONSTRAINT seguimiento_observaciones_version CHECK (version >= 1),
      CONSTRAINT seguimiento_observaciones_coherencia CHECK (
        (estado = 'ABIERTA' AND respuesta IS NULL AND respondida_en IS NULL AND respondida_por_cuenta_id IS NULL AND resolucion IS NULL AND resuelta_en IS NULL AND resuelta_por_cuenta_id IS NULL)
        OR (estado = 'ATENDIDA' AND respuesta IS NOT NULL AND respondida_en IS NOT NULL AND respondida_por_cuenta_id IS NOT NULL AND resolucion IS NULL AND resuelta_en IS NULL AND resuelta_por_cuenta_id IS NULL)
        OR (estado = 'RESUELTA' AND respuesta IS NOT NULL AND respondida_en IS NOT NULL AND respondida_por_cuenta_id IS NOT NULL AND resolucion IS NOT NULL AND resuelta_en IS NOT NULL AND resuelta_por_cuenta_id IS NOT NULL))
    );
    CREATE INDEX seguimiento_observaciones_por_estado ON seguimiento_observaciones (contratacion_id, estado, numero);

    CREATE FUNCTION seguimiento_observaciones_insertar() RETURNS trigger LANGUAGE plpgsql AS $fn$
    DECLARE estado_contratacion text; siguiente integer;
    BEGIN
      SELECT estado INTO estado_contratacion FROM contrataciones WHERE id = NEW.contratacion_id;
      IF estado_contratacion IS DISTINCT FROM 'CIERRE_SOLICITADO' THEN
        RAISE EXCEPTION 'Solo se registran observaciones con la contratación en cierre solicitado' USING ERRCODE = '23514';
      END IF;
      SELECT COALESCE(max(numero), 0) + 1 INTO siguiente FROM seguimiento_observaciones WHERE contratacion_id = NEW.contratacion_id;
      IF NEW.numero <> siguiente THEN
        RAISE EXCEPTION 'El número de la observación debe ser el siguiente de la contratación' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    CREATE TRIGGER seguimiento_observaciones_al_insertar BEFORE INSERT ON seguimiento_observaciones FOR EACH ROW EXECUTE FUNCTION seguimiento_observaciones_insertar();

    CREATE FUNCTION seguimiento_observaciones_proteger() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Las observaciones no se eliminan' USING ERRCODE = '23514';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.contratacion_id IS DISTINCT FROM OLD.contratacion_id OR NEW.numero IS DISTINCT FROM OLD.numero
         OR NEW.autor_cuenta_id IS DISTINCT FROM OLD.autor_cuenta_id OR NEW.texto IS DISTINCT FROM OLD.texto OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad, el autor y el texto original de una observación no cambian' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'RESUELTA' THEN
        RAISE EXCEPTION 'Una observación resuelta es de solo lectura' USING ERRCODE = '23514';
      END IF;
      IF NOT ((OLD.estado = 'ABIERTA' AND NEW.estado = 'ATENDIDA') OR (OLD.estado = 'ATENDIDA' AND NEW.estado = 'RESUELTA')) THEN
        RAISE EXCEPTION 'Transición de observación no válida' USING ERRCODE = '23514';
      END IF;
      IF OLD.respuesta IS NOT NULL AND (NEW.respuesta IS DISTINCT FROM OLD.respuesta OR NEW.respondida_en IS DISTINCT FROM OLD.respondida_en
         OR NEW.respondida_por_cuenta_id IS DISTINCT FROM OLD.respondida_por_cuenta_id) THEN
        RAISE EXCEPTION 'La respuesta de una observación no se sobrescribe' USING ERRCODE = '23514';
      END IF;
      IF NEW.version <> OLD.version + 1 THEN
        RAISE EXCEPTION 'La versión de una observación crece de uno en uno' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    CREATE TRIGGER seguimiento_observaciones_al_modificar BEFORE UPDATE OR DELETE ON seguimiento_observaciones FOR EACH ROW EXECUTE FUNCTION seguimiento_observaciones_proteger();`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DO $do$ BEGIN
      IF EXISTS (SELECT 1 FROM seguimiento_observaciones) THEN
        RAISE EXCEPTION 'Existen observaciones registradas: no se revierte la migración 1796000000011';
      END IF;
    END $do$;
    DROP TABLE seguimiento_observaciones;
    DROP FUNCTION seguimiento_observaciones_proteger();
    DROP FUNCTION seguimiento_observaciones_insertar();`);
  }
}
