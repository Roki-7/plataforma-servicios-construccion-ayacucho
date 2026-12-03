import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000005 · Solicitudes (004, data-model.md §4). Aditiva: admite el estado `CONTRATADA` y el tipo de bitácora `CONTRATADA`, y trata una solicitud
 * `CONTRATADA` como de solo lectura (salvo los contadores de archivos). Solo admite la transición `ABIERTA → CONTRATADA`. Reversible mientras no existan filas con
 * el estado nuevo.
 */
export class SolicitudesContratada1796000000005 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    ALTER TABLE solicitudes DROP CONSTRAINT solicitudes_estado_dominio;
    ALTER TABLE solicitudes ADD CONSTRAINT solicitudes_estado_dominio CHECK (estado IN ('BORRADOR','ABIERTA','CERRADA','CONTRATADA'));
    ALTER TABLE solicitudes_bitacora DROP CONSTRAINT solicitudes_bitacora_tipo;
    ALTER TABLE solicitudes_bitacora ADD CONSTRAINT solicitudes_bitacora_tipo CHECK (tipo IN ('CREADA','BORRADOR_EDITADO','PUBLICADA','EDITADA','PRIVACIDAD_CAMBIADA','CERRADA','CONTRATADA'));

    CREATE OR REPLACE FUNCTION solicitudes_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.cliente_cuenta_id IS DISTINCT FROM OLD.cliente_cuenta_id OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una solicitud no cambia' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado IN ('CERRADA','CONTRATADA') THEN
        IF (to_jsonb(NEW) - 'archivos_cantidad' - 'archivos_bytes') IS DISTINCT FROM (to_jsonb(OLD) - 'archivos_cantidad' - 'archivos_bytes') THEN
          RAISE EXCEPTION 'Una solicitud cerrada o contratada es de solo lectura' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END IF;
      IF NEW.estado = 'CONTRATADA' AND OLD.estado <> 'ABIERTA' THEN
        RAISE EXCEPTION 'Solo una solicitud abierta puede quedar contratada' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'ABIERTA' AND NEW.estado = 'BORRADOR' THEN
        RAISE EXCEPTION 'Una solicitud publicada no vuelve a borrador' USING ERRCODE = '23514';
      END IF;
      IF NEW.version < OLD.version OR NEW.version_trabajo < OLD.version_trabajo THEN
        RAISE EXCEPTION 'Las versiones de una solicitud no retroceden' USING ERRCODE = '23514';
      END IF;
      IF OLD.publicada_en IS NOT NULL AND (NEW.publicada_en IS DISTINCT FROM OLD.publicada_en OR NEW.tipo IS DISTINCT FROM OLD.tipo
          OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id
          OR NEW.servicio_id IS DISTINCT FROM OLD.servicio_id OR NEW.servicio_titulo IS DISTINCT FROM OLD.servicio_titulo
          OR NEW.servicio_categoria_id IS DISTINCT FROM OLD.servicio_categoria_id) THEN
        RAISE EXCEPTION 'Estos datos no cambian después de publicar' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    CREATE OR REPLACE FUNCTION solicitudes_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.cliente_cuenta_id IS DISTINCT FROM OLD.cliente_cuenta_id OR NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'La identidad de una solicitud no cambia' USING ERRCODE = '23514';
      END IF;
      IF OLD.estado = 'CERRADA' THEN
        IF (to_jsonb(NEW) - 'archivos_cantidad' - 'archivos_bytes') IS DISTINCT FROM (to_jsonb(OLD) - 'archivos_cantidad' - 'archivos_bytes') THEN
          RAISE EXCEPTION 'Una solicitud cerrada es de solo lectura' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END IF;
      IF OLD.estado = 'ABIERTA' AND NEW.estado = 'BORRADOR' THEN
        RAISE EXCEPTION 'Una solicitud publicada no vuelve a borrador' USING ERRCODE = '23514';
      END IF;
      IF NEW.version < OLD.version OR NEW.version_trabajo < OLD.version_trabajo THEN
        RAISE EXCEPTION 'Las versiones de una solicitud no retroceden' USING ERRCODE = '23514';
      END IF;
      IF OLD.publicada_en IS NOT NULL AND (NEW.publicada_en IS DISTINCT FROM OLD.publicada_en OR NEW.tipo IS DISTINCT FROM OLD.tipo
          OR NEW.prestador_id IS DISTINCT FROM OLD.prestador_id OR NEW.prestador_cuenta_id IS DISTINCT FROM OLD.prestador_cuenta_id
          OR NEW.servicio_id IS DISTINCT FROM OLD.servicio_id OR NEW.servicio_titulo IS DISTINCT FROM OLD.servicio_titulo
          OR NEW.servicio_categoria_id IS DISTINCT FROM OLD.servicio_categoria_id) THEN
        RAISE EXCEPTION 'Estos datos no cambian después de publicar' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    ALTER TABLE solicitudes_bitacora DROP CONSTRAINT solicitudes_bitacora_tipo;
    ALTER TABLE solicitudes_bitacora ADD CONSTRAINT solicitudes_bitacora_tipo CHECK (tipo IN ('CREADA','BORRADOR_EDITADO','PUBLICADA','EDITADA','PRIVACIDAD_CAMBIADA','CERRADA'));
    ALTER TABLE solicitudes DROP CONSTRAINT solicitudes_estado_dominio;
    ALTER TABLE solicitudes ADD CONSTRAINT solicitudes_estado_dominio CHECK (estado IN ('BORRADOR','ABIERTA','CERRADA'));`);
  }
}
