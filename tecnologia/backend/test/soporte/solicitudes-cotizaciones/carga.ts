import pg from 'pg';
import { HashArgon2id } from '../../../src/modulos/usuarios-acceso/infraestructura/seguridad/argon2id.js';
import { cargaNominal002, generarCarga002 } from '../prestadores-catalogo/carga.js';

// T104 · Cargador de datos FICTICIOS y reproducibles de PR01 para la 003. Se vuelca en una base descartable `ayacucho_003_test_<id>` (nunca en la de validación) en una sola transacción.
// Volumen de la propuesta: los 1 000 prestadores y 5 000 servicios de la semilla de carga de la 002, 20 000 solicitudes publicadas ABIERTAS y 40 000 cotizaciones (dos por solicitud,
// de prestadores distintos). Todo sale de una semilla: la misma semilla produce los mismos datos y los mismos totales esperados.
export interface ConfiguracionCarga003 {
  readonly semilla: number; readonly prestadores: number; readonly servicios: number; readonly clientes: number; readonly solicitudes: number; readonly cotizacionesPorSolicitud: number;
}
export const cargaNominal003: ConfiguracionCarga003 = { semilla: cargaNominal002.semilla, prestadores: 1_000, servicios: 5_000, clientes: 200, solicitudes: 20_000, cotizacionesPorSolicitud: 2 };
export const contrasenaDeCarga003 = 'Frase privada ficticia de carga tres';

/** Resultados esperados de las aserciones de corrección de k6, calculados por el cargador a partir de los datos y no de las respuestas. */
export interface ManifiestoCarga003 {
  readonly semilla: number; readonly clientes: number; readonly prestadores: number; readonly solicitudes: number; readonly cotizaciones: number; readonly solicitudesPorCliente: number;
  readonly cotizacionesPorSolicitud: number; readonly tamanoPagina: number; readonly contrasena: string;
  /** Cuentas de los usuarios virtuales (correos ficticios). Los primeros `clientes` son dueños de solicitudes; los prestadores son los primeros de la semilla de 002. */
  readonly cuentasClientes: readonly string[]; readonly cuentasPrestadores: readonly string[];
}

const uuid = (prefijo: string, n: number) => `00000000-0000-4003-${prefijo}-${String(n).padStart(12, '0')}`;
export const idCliente003 = (i: number) => uuid('8100', i);
export const correoCliente003 = (i: number) => `carga-cliente-${i}@example.invalid`;
export const correoPrestador003 = (i: number) => `carga-prestador-${i}@example.invalid`;

export function manifiestoDeCarga003(c: ConfiguracionCarga003, usuariosVirtuales = 25): ManifiestoCarga003 {
  if (c.solicitudes % c.clientes !== 0) throw new Error('El número de solicitudes debe ser múltiplo del de clientes para que el total por cliente sea exacto.');
  return { semilla: c.semilla, clientes: c.clientes, prestadores: c.prestadores, solicitudes: c.solicitudes, cotizaciones: c.solicitudes * c.cotizacionesPorSolicitud, solicitudesPorCliente: c.solicitudes / c.clientes,
    cotizacionesPorSolicitud: c.cotizacionesPorSolicitud, tamanoPagina: 20, contrasena: contrasenaDeCarga003,
    cuentasClientes: Array.from({ length: usuariosVirtuales }, (_, i) => correoCliente003(i)), cuentasPrestadores: Array.from({ length: usuariosVirtuales }, (_, i) => correoPrestador003(i)) };
}

/** Vuelca el conjunto de carga. `url` debe apuntar a una base migrada de la 003 con nombre descartable. Devuelve los conteos cargados. */
export async function cargarDatos003(url: string, configuracion: ConfiguracionCarga003 = cargaNominal003): Promise<Record<string, number>> {
  if (!/\/ayacucho_003_test_[0-9a-f]{32}$/.test(new URL(url).pathname)) throw new Error('Solo se carga en una base descartable de 003.');
  const carga = generarCarga002({ semilla: configuracion.semilla, prestadores: configuracion.prestadores, servicios: configuracion.servicios, tamanoPagina: 20 });
  const hash = await new HashArgon2id().crear(contrasenaDeCarga003);
  const cliente = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 }); await cliente.connect();
  try {
    await cliente.query('BEGIN');
    // Catálogo y oferta (la semilla de carga de 002).
    for (const grupo of [carga.categorias.filter(c => c.nivel === 1), carga.categorias.filter(c => c.nivel === 2)]) {
      await cliente.query(`INSERT INTO catalogo_clasificaciones(id, nombre, nombre_normalizado, nivel, categoria_padre_id, activa) SELECT * FROM unnest($1::uuid[], $2::varchar[], $3::text[], $4::smallint[], $5::uuid[], $6::boolean[])`,
        [grupo.map(c => c.id), grupo.map(c => c.nombre), grupo.map(c => c.nombre.toLowerCase()), grupo.map(c => c.nivel), grupo.map(c => c.padreId), grupo.map(c => c.activa)]);
    }
    const p = carga.prestadores;
    await cliente.query(`INSERT INTO prestadores_perfiles(id, cuenta_id, nombre_publico, tipo, experiencia, disponibilidad_declarada, publicable) SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::varchar[], $4::text[], $5::varchar[], $6::boolean[], $7::boolean[])`,
      [p.map(x => x.id), p.map(x => x.cuentaId), p.map(x => x.nombre), p.map(x => x.tipo), p.map(x => x.experiencia), p.map(x => x.disponible), p.map(x => x.publicable)]);
    const esp = p.flatMap(x => x.especialidades.map(e => [x.id, e] as const)); const zon = p.flatMap(x => x.distritos.map(z => [x.id, z] as const));
    await cliente.query('INSERT INTO prestadores_especialidades(prestador_id, categoria_id) SELECT * FROM unnest($1::uuid[], $2::uuid[])', [esp.map(e => e[0]), esp.map(e => e[1])]);
    await cliente.query('INSERT INTO prestadores_zonas(prestador_id, distrito_codigo) SELECT * FROM unnest($1::uuid[], $2::text[])', [zon.map(z => z[0]), zon.map(z => z[1])]);
    const lu = (l: readonly string[]) => `{${l.join(',')}}`; const lt = (l: readonly string[]) => `{${l.map(v => `"${v}"`).join(',')}}`;
    await cliente.query(`INSERT INTO catalogo_proyeccion_prestadores(prestador_id, nombre_publico, tipo, disponibilidad_declarada, especialidades, distritos, publicable)
      SELECT a, b, c, d, e::uuid[], f::text[], g FROM unnest($1::uuid[], $2::varchar[], $3::text[], $4::boolean[], $5::text[], $6::text[], $7::boolean[]) AS t(a, b, c, d, e, f, g)`,
      [p.map(x => x.id), p.map(x => x.nombre), p.map(x => x.tipo), p.map(x => x.disponible), p.map(x => lu(x.especialidades)), p.map(x => lt(x.distritos)), p.map(x => x.publicable)]);
    const s = carga.servicios;
    await cliente.query(`INSERT INTO catalogo_servicios(id, prestador_id, categoria_id, titulo, descripcion, estado) SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::varchar[], $5::varchar[], $6::text[])`,
      [s.map(x => x.id), s.map(x => x.prestadorId), s.map(x => x.categoriaId), s.map(x => x.titulo), s.map(x => x.descripcion), s.map(x => x.estado)]);
    // Cuentas ficticias: una por prestador (la de su perfil) y `clientes` clientes, todas con la misma contraseña (un solo hash: no se calcula uno por cuenta).
    await cliente.query(`INSERT INTO usuarios(id, correo, nombre_mostrar, contrasena_hash, version_credencial, politica_privacidad_version, privacidad_aceptada_en, fallos_consecutivos, version, creada_en, actualizada_en)
      SELECT id, correo, 'Cuenta ficticia de carga', $3, 1, '001-v1', now(), 0, 1, now(), now()
      FROM (SELECT x.cuenta AS id, 'carga-prestador-' || (x.n - 1) || '@example.invalid' AS correo FROM unnest($1::uuid[]) WITH ORDINALITY AS x(cuenta, n)
            UNION ALL SELECT x.cuenta, 'carga-cliente-' || (x.n - 1) || '@example.invalid' FROM unnest($2::uuid[]) WITH ORDINALITY AS x(cuenta, n)) cuentas`,
      [p.map(x => x.cuentaId), Array.from({ length: configuracion.clientes }, (_, i) => idCliente003(i)), hash]);
    await cliente.query(`INSERT INTO perfiles_habilitados(usuario_id, perfil, confirmado_por_titular_en) SELECT unnest($1::uuid[]), 'prestador', now()`, [p.map(x => x.cuentaId)]);
    await cliente.query(`INSERT INTO perfiles_habilitados(usuario_id, perfil, confirmado_por_titular_en) SELECT unnest($1::uuid[]), 'cliente', now()`, [Array.from({ length: configuracion.clientes }, (_, i) => idCliente003(i))]);
    // 20 000 solicitudes publicadas ABIERTAS repartidas entre las categorías de segundo nivel y los cinco distritos, y sus versiones 1.
    const hijas = carga.categorias.filter(c => c.nivel === 2 && c.activa).map(c => c.id);
    const distritos = ['ayacucho', 'carmen-alto', 'san-juan-bautista', 'jesus-nazareno', 'andres-avelino-caceres-dorregaray'];
    await cliente.query(`INSERT INTO solicitudes(id, cliente_cuenta_id, tipo, estado, descripcion, medidas, categoria_id, distrito_codigo, fecha_desde, fecha_hasta, version, version_trabajo, creada_en, actualizada_en, publicada_en)
      SELECT ('00000000-0000-4003-8200-' || lpad(n::text, 12, '0'))::uuid, ('00000000-0000-4003-8100-' || lpad((n % $1::int)::text, 12, '0'))::uuid, 'PUBLICADA', 'ABIERTA',
        'Solicitud ficticia de carga número ' || n || ': trabajo de construcción en el distrito indicado.', '3 m de largo por 2 m de alto', ($2::uuid[])[1 + n % cardinality($2::uuid[])], ($3::text[])[1 + n % 5],
        date '2031-03-10', date '2031-03-20', 1, 1, now() - (n || ' seconds')::interval, now() - (n || ' seconds')::interval, now() - (n || ' seconds')::interval
      FROM generate_series(0, $4::int - 1) AS n`, [configuracion.clientes, hijas, distritos, configuracion.solicitudes]);
    await cliente.query(`INSERT INTO solicitudes_versiones(solicitud_id, numero, descripcion, medidas, categoria_id, distrito_codigo, fecha_desde, fecha_hasta, archivos, creada_por_cuenta_id)
      SELECT id, 1, descripcion, medidas, categoria_id, distrito_codigo, fecha_desde, fecha_hasta, '[]'::jsonb, cliente_cuenta_id FROM solicitudes`);
    // 40 000 cotizaciones: dos por solicitud, de prestadores distintos, y su versión 1.
    await cliente.query(`INSERT INTO cotizaciones(id, solicitud_id, prestador_id, prestador_cuenta_id, estado)
      SELECT ('00000000-0000-4003-8300-' || lpad((n * $3::int + k)::text, 12, '0'))::uuid, ('00000000-0000-4003-8200-' || lpad(n::text, 12, '0'))::uuid,
        ($1::uuid[])[1 + (n * 7 + k * 13) % cardinality($1::uuid[])], ($2::uuid[])[1 + (n * 7 + k * 13) % cardinality($2::uuid[])], 'ACTIVA'
      FROM generate_series(0, $4::int - 1) AS n, generate_series(0, $3::int - 1) AS k`, [p.map(x => x.id), p.map(x => x.cuentaId), configuracion.cotizacionesPorSolicitud, configuracion.solicitudes]);
    await cliente.query(`INSERT INTO cotizaciones_versiones(cotizacion_id, numero, version_trabajo_solicitud, tipo, alcance, forma_calculo, vigente_hasta) SELECT id, 1, 1, 'ESTIMADA', 'Alcance ficticio de carga.', 'S/ 80 por metro cuadrado', timestamptz '2031-12-31T00:00:00Z' FROM cotizaciones`);
    const cuenta = async (tabla: string, donde = 'true') => Number((await cliente.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE ${donde}`)).rows[0].n);
    const conteos = { prestadores: await cuenta('prestadores_perfiles'), servicios: await cuenta('catalogo_servicios'), usuarios: await cuenta('usuarios'), solicitudesAbiertas: await cuenta('solicitudes', "estado = 'ABIERTA' AND tipo = 'PUBLICADA'"),
      cotizaciones: await cuenta('cotizaciones'), versionesCotizacion: await cuenta('cotizaciones_versiones') };
    if (conteos.prestadores !== configuracion.prestadores || conteos.servicios !== configuracion.servicios || conteos.solicitudesAbiertas !== configuracion.solicitudes || conteos.cotizaciones !== configuracion.solicitudes * configuracion.cotizacionesPorSolicitud) {
      throw new Error(`Los conteos cargados no son los previstos: ${JSON.stringify(conteos)}`);
    }
    await cliente.query('COMMIT');
    await cliente.query('ANALYZE');
    return conteos;
  } catch (error) { await cliente.query('ROLLBACK').catch(() => undefined); throw error; } finally { await cliente.end(); }
}
