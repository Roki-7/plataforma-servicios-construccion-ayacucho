import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { normalizarNombre } from '../../../src/modulos/catalogo/dominio/gestion-clasificaciones.js';

export const catalogoFicticio007 = {
  construccion: '00000000-0000-4000-8000-000000000701',
  mantenimiento: '00000000-0000-4000-8000-000000000702',
  plomeria: '00000000-0000-4000-8000-000000000703',
  electricidad: '00000000-0000-4000-8000-000000000704',
  reparacionConstruccion: '00000000-0000-4000-8000-000000000705',
  reparacionMantenimiento: '00000000-0000-4000-8000-000000000706',
  padreInactivo: '00000000-0000-4000-8000-000000000707',
  hijoDeInactiva: '00000000-0000-4000-8000-000000000708',
  inactiva: '00000000-0000-4000-8000-000000000709',
  albanileria: '00000000-0000-4000-8000-000000000710',
  pintura: '00000000-0000-4000-8000-000000000711',
} as const;
/** Prestadores ficticios sin cuenta de acceso (solo proyección pública de la 002). */
export const prestadoresFicticios007 = {
  carmenAlto: '00000000-0000-4000-8000-000000000720',
} as const;
/** Servicios de Plomería visibles del prestador «Oferta ficticia visible»: 2 nominales y 22 paginados. */
export const plomeriaVisibles007 = 24;

export async function sembrar007(url: string, hash = '$argon2id$fixture-007') {
  const db = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  const c = catalogoFicticio007;
  const cuenta = async (nombre: string, perfiles: readonly string[]) => {
    const id = randomUUID();
    const correo = nombre + '@example.invalid';
    await db.query(`INSERT INTO usuarios (id,correo,nombre_mostrar,contrasena_hash,politica_privacidad_version,privacidad_aceptada_en)
      VALUES($1,$2,$3,$4,'fixture-007',CURRENT_TIMESTAMP)`, [id, correo, nombre, hash]);
    for (const perfil of perfiles) await db.query(`INSERT INTO perfiles_habilitados(usuario_id,perfil,confirmado_por_titular_en)
      VALUES($1,$2,CURRENT_TIMESTAMP)`, [id, perfil]);
    return { id, correo, perfiles };
  };
  const sesion = async (id: string, vencida = false) => {
    const token = randomBytes(32).toString('base64url');
    await db.query(`INSERT INTO sesiones(id,usuario_id,acceso_digest,renovacion_digest,creada_en,acceso_vence_en,renovacion_vence_en)
        VALUES($1,$2,$3,$4,clock_timestamp()-interval '2 hours',
          CASE WHEN $5::boolean THEN clock_timestamp()-interval '1 hour' ELSE clock_timestamp()+interval '30 minutes' END,
          clock_timestamp()+interval '1 day')`,
      [randomUUID(), id, createHash('sha256').update(token).digest(), randomBytes(32), vencida]);
    return token;
  };
  try {
    await db.connect();
    await db.query('BEGIN');
    const cliente = await cuenta('cliente007', ['cliente']);
    const doble = await cuenta('doble007', ['cliente', 'prestador']);
    const prestador = await cuenta('prestador007', ['prestador']);
    const clasificaciones = [
      [c.construccion, 'Construcción', null, true], [c.mantenimiento, 'Mantenimiento', null, true],
      [c.plomeria, 'Plomería', null, true], [c.electricidad, 'Electricidad', null, true],
      [c.reparacionConstruccion, 'Reparación', c.construccion, true],
      [c.reparacionMantenimiento, 'Reparación', c.mantenimiento, true],
      [c.padreInactivo, 'Rama cerrada', null, false], [c.hijoDeInactiva, 'Trabajo heredado', c.padreInactivo, true],
      [c.inactiva, 'Trabajo retirado', null, false],
      [c.albanileria, 'Albañilería', c.construccion, true], [c.pintura, 'Pintura', null, true],
    ] as const;
    for (const [id, nombre, padre, activa] of clasificaciones) {
      await db.query(`INSERT INTO catalogo_clasificaciones(id,nombre,nombre_normalizado,categoria_padre_id,nivel,activa)
        VALUES($1,$2,$3,$4,$5,$6)`, [id, nombre, normalizarNombre(nombre), padre, padre ? 2 : 1, activa]);
    }
    await db.query(`INSERT INTO catalogo_proyeccion_prestadores
      (prestador_id,nombre_publico,tipo,disponibilidad_declarada,especialidades,distritos,publicable)
      VALUES($1,'Oferta ficticia visible','TECNICO',true,$2,ARRAY['ayacucho'],true),
      ($3,'Oferta ficticia privada','TECNICO',true,$2,ARRAY['ayacucho'],false),
      ($4,'Oferta ficticia Carmen Alto','EMPRESA',false,$5,ARRAY['carmen-alto','ayacucho'],true)`,
    [prestador.id, [c.construccion, c.plomeria, c.electricidad, c.reparacionConstruccion], doble.id,
      prestadoresFicticios007.carmenAlto, [c.electricidad, c.albanileria]]);
    for (const [titular, categoria, titulo, estado] of [
      [prestador.id, c.reparacionConstruccion, 'Reparación ficticia de muro', 'PUBLICADO'],
      [prestador.id, c.plomeria, 'Reparación ficticia de tubería', 'PUBLICADO'],
      [prestador.id, c.electricidad, 'Mantenimiento eléctrico ficticio', 'PUBLICADO'],
      [prestador.id, c.plomeria, 'Servicio ficticio pausado', 'PAUSADO'],
      [doble.id, c.plomeria, 'Servicio ficticio privado', 'PUBLICADO'],
      [prestador.id, c.hijoDeInactiva, 'Servicio ficticio con padre inactivo', 'PUBLICADO'],
      [prestador.id, c.plomeria, 'Tubería ficticia de cocina', 'PUBLICADO'],
      [prestadoresFicticios007.carmenAlto, c.albanileria, 'Muro ficticio de ladrillo', 'PUBLICADO'],
      [prestadoresFicticios007.carmenAlto, c.electricidad, 'Instalación eléctrica ficticia', 'PUBLICADO'],
    ]) {
      await db.query(`INSERT INTO catalogo_servicios(id,prestador_id,categoria_id,titulo,descripcion,estado)
        VALUES($1,$2,$3,$4,'Datos ficticios 007',$5)`, [randomUUID(), titular, categoria, titulo, estado]);
    }
    await db.query(`INSERT INTO catalogo_servicios(id,prestador_id,categoria_id,titulo,descripcion,estado)
      SELECT gen_random_uuid(),$1,$2,'Gasfitería ficticia ' || lpad(n::text,2,'0'),'Datos ficticios 007','PUBLICADO' FROM generate_series(1,22) n`,
    [prestador.id, c.plomeria]);
    const tokens = {
      cliente: await sesion(cliente.id), segunda: await sesion(cliente.id), doble: await sesion(doble.id),
      prestador: await sesion(prestador.id), vencida: await sesion(cliente.id, true),
    };
    await db.query('COMMIT');
    return { cliente, doble, prestador, tokens };
  } finally {
    await db.end();
  }
}
