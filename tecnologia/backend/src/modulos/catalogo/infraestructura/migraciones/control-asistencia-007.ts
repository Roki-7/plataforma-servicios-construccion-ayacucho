import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ControlAsistencia1797000000001 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE catalogo_asistencia_demostraciones (
      id uuid PRIMARY KEY,
      intentos integer NOT NULL DEFAULT 0 CHECK (intentos >= 0),
      coste bigint NOT NULL DEFAULT 0 CHECK (coste >= 0),
      generacion bigint NOT NULL DEFAULT 0 CHECK (generacion >= 0),
      pausa_hasta timestamptz
    );
    CREATE TABLE catalogo_asistencia_intentos (
      id uuid PRIMARY KEY,
      demostracion uuid NOT NULL REFERENCES catalogo_asistencia_demostraciones(id),
      cuenta uuid NOT NULL,
      huella_clave bytea NOT NULL CHECK (octet_length(huella_clave)=32),
      huella_peticion bytea NOT NULL CHECK (octet_length(huella_peticion)=32),
      admitido_en timestamptz NOT NULL,
      vence_despacho timestamptz NOT NULL,
      reserva bigint NOT NULL CHECK (reserva > 0),
      generacion bigint NOT NULL CHECK (generacion >= 0),
      estado text NOT NULL CHECK (estado IN ('reservado', 'enviado', 'cerrado', 'sin_envio')),
      resultado jsonb,
      vence_resultado timestamptz,
      UNIQUE (demostracion, cuenta, huella_clave)
    );
    CREATE INDEX catalogo_asistencia_por_demo ON catalogo_asistencia_intentos(demostracion, admitido_en)
      WHERE estado <> 'sin_envio';
    CREATE INDEX catalogo_asistencia_por_cuenta ON catalogo_asistencia_intentos(demostracion, cuenta, admitido_en)
      WHERE estado <> 'sin_envio';`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE catalogo_asistencia_intentos; DROP TABLE catalogo_asistencia_demostraciones');
  }
}
