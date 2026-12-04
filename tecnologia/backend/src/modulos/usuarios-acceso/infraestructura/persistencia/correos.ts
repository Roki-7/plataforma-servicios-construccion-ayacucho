import type { DataSource } from 'typeorm';

/** Lectura de una sola columna de `usuarios` (006). Una sentencia parametrizada, sin bloqueo y sin conservar la conexión. */
export class CorreosPostgres {
  constructor(private readonly db: DataSource) {}
  async correoDe(cuentaId: string): Promise<string | null> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cuentaId)) return null;
    const filas = await this.db.query('SELECT correo FROM usuarios WHERE id = $1::uuid', [cuentaId]) as { correo: string }[];
    return filas[0]?.correo ?? null;
  }
}
