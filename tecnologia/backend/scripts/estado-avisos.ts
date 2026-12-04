import pg from 'pg';
import { exigirBase003, leerConfiguracion003 } from './entorno-003.js';

// `avisos:estado` (006). Resumen operativo de la entrega por correo de los avisos de la base dedicada: cantidades por estado y motivo, el más antiguo pendiente y el último envío.
// Solo agregados: nunca imprime correos, identificadores, cuentas ni contenidos.
const cliente = new pg.Client({ connectionString: exigirBase003((await leerConfiguracion003())['DATABASE_URL']).href });
try {
  await cliente.connect();
  const porEstado = await cliente.query(`SELECT entrega_correo AS estado, COALESCE(motivo_entrega, '-') AS motivo, count(*)::int AS cantidad FROM avisos_negocio GROUP BY 1, 2 ORDER BY 1, 2`);
  const tiempos = await cliente.query(`SELECT COALESCE(round(extract(epoch FROM clock_timestamp() - min(proximo_intento_en) FILTER (WHERE entrega_correo = 'PENDIENTE')))::text, '-') AS pendiente_mas_antiguo_s,
    COALESCE(to_char(max(enviado_en) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '-') AS ultimo_envio FROM avisos_negocio`);
  process.stdout.write('Entrega por correo de avisos de negocio (cantidades):\n');
  for (const f of porEstado.rows) process.stdout.write(`  ${String(f.estado).padEnd(10)} ${String(f.motivo).padEnd(24)} ${f.cantidad}\n`);
  process.stdout.write(`Pendiente más antiguo (s de espera): ${tiempos.rows[0].pendiente_mas_antiguo_s}\nÚltimo envío: ${tiempos.rows[0].ultimo_envio}\n`);
} catch (error) {
  process.stderr.write(`No se pudo leer el estado de los avisos: ${error instanceof Error ? error.message.slice(0, 120) : 'error desconocido'}\n`); process.exitCode = 1;
} finally { await cliente.end().catch(() => undefined); }
