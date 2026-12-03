import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migración 1796000000004 · Contrataciones (data-model.md §1–§3). Segunda barrera de las reglas de negocio: la aplicación valida primero y estas restricciones y
 * disparadores garantizan que ninguna escritura incorrecta, ni siquiera concurrente, quede persistida. Sin claves foráneas hacia otros módulos. Es reversible.
 *
 * Los nombres `ux_contratacion_activa` y `contrataciones_*` son contrato: el dominio los usa para traducir 23505 y 23514 a errores de negocio.
 */
export class Contrataciones1796000000004 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
    CREATE TABLE contrataciones (
      id uuid PRIMARY KEY,
      solicitud_id uuid NOT NULL,
      cotizacion_id uuid NOT NULL,
      cliente_cuenta_id uuid NOT NULL,
      prestador_id uuid NOT NULL,
      prestador_cuenta_id uuid NOT NULL,
      estado text NOT NULL,
      causa text,
      fecha_limite timestamptz NOT NULL,
      version integer NOT NULL DEFAULT 1,
      creada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      actualizada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      CONSTRAINT contrataciones_estado_dominio CHECK (estado IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA')),
      CONSTRAINT contrataciones_causa_dominio CHECK (causa IS NULL OR causa IN ('SELECCION_RETIRADA','SOLICITUD_EDITADA','SOLICITUD_CERRADA')),
      CONSTRAINT contrataciones_causa_coherente CHECK ((estado = 'CANCELADA') = (causa IS NOT NULL)),
      CONSTRAINT contrataciones_version_minima CHECK (version >= 1),
      CONSTRAINT contrataciones_plazo_coherente CHECK (fecha_limite > creada_en),
      CONSTRAINT contrataciones_sin_autocontratacion CHECK (cliente_cuenta_id <> prestador_cuenta_id)
    );
    CREATE UNIQUE INDEX ux_contratacion_activa ON contrataciones (solicitud_id) WHERE estado IN ('EN_CONFIRMACION','CONFIRMADA','EN_EJECUCION','CIERRE_SOLICITADO');
    CREATE INDEX contrataciones_por_cliente ON contrataciones (cliente_cuenta_id, estado, actualizada_en DESC, id);
    CREATE INDEX contrataciones_por_prestador ON contrataciones (prestador_cuenta_id, estado, actualizada_en DESC, id);
    CREATE INDEX contrataciones_por_solicitud ON contrataciones (solicitud_id, creada_en, id);
    CREATE INDEX contrataciones_por_vencer ON contrataciones (fecha_limite) WHERE estado = 'EN_CONFIRMACION';

    CREATE FUNCTION contrataciones_conservadas() RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN RAISE EXCEPTION 'Las contrataciones y su historial no se eliminan ni se modifican' USING ERRCODE = '23514'; END;
    $fn$;
    CREATE TRIGGER contrataciones_sin_borrado BEFORE DELETE ON contrataciones FOR EACH ROW EXECUTE FUNCTION contrataciones_conservadas();

    CREATE FUNCTION contrataciones_proteger_cambios() RETURNS trigger LANGUAGE plpgsql AS $fn$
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
    CREATE TRIGGER contrataciones_proteger BEFORE UPDATE ON contrataciones FOR EACH ROW EXECUTE FUNCTION contrataciones_proteger_cambios();

    CREATE TABLE contrataciones_terminos (
      contratacion_id uuid PRIMARY KEY REFERENCES contrataciones(id),
      cotizacion_version integer NOT NULL,
      version_trabajo_solicitud integer NOT NULL,
      alcance varchar(2000) NOT NULL,
      exclusiones varchar(2000), materiales varchar(2000), mano_de_obra varchar(2000),
      precio_centimos bigint NOT NULL,
      forma_calculo varchar(1000),
      plazo_dias integer NOT NULL,
      vigente_hasta timestamptz NOT NULL,
      condiciones_pago varchar(1000) NOT NULL,
      aceptados_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      CONSTRAINT contrataciones_terminos_versiones CHECK (cotizacion_version >= 1 AND version_trabajo_solicitud >= 1),
      CONSTRAINT contrataciones_terminos_alcance CHECK (btrim(alcance) <> ''),
      CONSTRAINT contrataciones_terminos_precio CHECK (precio_centimos > 0 AND precio_centimos <= 9007199254740991),
      CONSTRAINT contrataciones_terminos_plazo CHECK (plazo_dias > 0)
    );
    CREATE TRIGGER contrataciones_terminos_inmutables BEFORE UPDATE OR DELETE ON contrataciones_terminos FOR EACH ROW EXECUTE FUNCTION contrataciones_conservadas();

    CREATE TABLE contrataciones_transiciones (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contratacion_id uuid NOT NULL REFERENCES contrataciones(id),
      desde text,
      hacia text NOT NULL,
      causa text,
      actor_rol text NOT NULL,
      actor_cuenta_id uuid,
      creada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
      CONSTRAINT contrataciones_transiciones_hacia CHECK (hacia IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA')),
      CONSTRAINT contrataciones_transiciones_desde CHECK (desde IS NULL OR desde = 'EN_CONFIRMACION'),
      CONSTRAINT contrataciones_transiciones_causa CHECK ((hacia = 'CANCELADA') = (causa IS NOT NULL)),
      CONSTRAINT contrataciones_transiciones_actor CHECK (actor_rol IN ('CLIENTE','PRESTADOR','SISTEMA')),
      CONSTRAINT contrataciones_transiciones_actor_coherente CHECK ((actor_rol = 'SISTEMA') = (actor_cuenta_id IS NULL)),
      CONSTRAINT contrataciones_transiciones_origen CHECK ((desde IS NULL) = (hacia = 'EN_CONFIRMACION'))
    );
    CREATE INDEX contrataciones_transiciones_por_contratacion ON contrataciones_transiciones (contratacion_id, id);
    CREATE TRIGGER contrataciones_transiciones_inmutables BEFORE UPDATE OR DELETE ON contrataciones_transiciones FOR EACH ROW EXECUTE FUNCTION contrataciones_conservadas();`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
    DROP TABLE contrataciones_transiciones;
    DROP TABLE contrataciones_terminos;
    DROP TABLE contrataciones;
    DROP FUNCTION contrataciones_proteger_cambios();
    DROP FUNCTION contrataciones_conservadas();`);
  }
}
