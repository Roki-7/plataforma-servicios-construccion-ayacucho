import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Estado del circuito de la asistencia 007 en la fila de demostración (data-model: «fallos técnicos consecutivos, estado y vencimiento de pausa, generación
 * del circuito y concesión de recuperación opcional»). Aditiva respecto de `ControlAsistencia1797000000001`: sin texto libre ni datos de cuentas.
 *   - `fallos_consecutivos`: fallos técnicos seguidos de la generación vigente.
 *   - `concesion_intento` y `concesion_hasta`: intento que tiene la única concesión de recuperación tras vencer una pausa, y su vencimiento.
 * `pausa_hasta` (existente) queda informado mientras dura la protección: vigente, pausa activa; vencido, fase de recuperación hasta un éxito vigente.
 */
export class CircuitoAsistencia1797000000002 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE catalogo_asistencia_demostraciones
      ADD COLUMN fallos_consecutivos integer NOT NULL DEFAULT 0 CHECK (fallos_consecutivos >= 0),
      ADD COLUMN concesion_intento uuid,
      ADD COLUMN concesion_hasta timestamptz,
      ADD CONSTRAINT catalogo_asistencia_concesion_completa CHECK ((concesion_intento IS NULL) = (concesion_hasta IS NULL))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE catalogo_asistencia_demostraciones DROP CONSTRAINT catalogo_asistencia_concesion_completa,
      DROP COLUMN concesion_hasta, DROP COLUMN concesion_intento, DROP COLUMN fallos_consecutivos`);
  }
}
