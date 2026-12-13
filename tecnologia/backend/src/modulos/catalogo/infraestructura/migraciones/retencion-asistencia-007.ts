import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Retención de la asistencia 007 (T054, decisión D4 del PO del 2026-12-11). Aditiva respecto de las dos migraciones anteriores de la 007:
 *   - `huella_peticion` admite NULL para poder retirarla a las 24 h, junto con el resultado repetible, sin borrar todavía el intento;
 *   - `eliminar_en` fija la fecha de eliminación de los contadores agregados de cada demostración;
 *   - un índice por antigüedad permite que la limpieza periódica recorra todas las demostraciones sin examinar la tabla completa.
 * No toca tablas de 001–006.
 */
export class RetencionAsistencia1797000000003 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE catalogo_asistencia_intentos ALTER COLUMN huella_peticion DROP NOT NULL;
    ALTER TABLE catalogo_asistencia_demostraciones ADD COLUMN eliminar_en timestamptz NOT NULL DEFAULT (now() + interval '180 days');
    CREATE INDEX catalogo_asistencia_por_antiguedad ON catalogo_asistencia_intentos(admitido_en);`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX catalogo_asistencia_por_antiguedad;
    ALTER TABLE catalogo_asistencia_demostraciones DROP COLUMN eliminar_en;
    DELETE FROM catalogo_asistencia_intentos WHERE huella_peticion IS NULL;
    ALTER TABLE catalogo_asistencia_intentos ALTER COLUMN huella_peticion SET NOT NULL;`);
  }
}
