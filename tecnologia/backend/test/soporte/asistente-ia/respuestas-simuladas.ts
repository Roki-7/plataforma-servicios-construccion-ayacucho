/**
 * Salidas simuladas del intérprete por descripción ficticia. Solo contienen descriptores sin autoridad (nombre y padre opcional): los identificadores,
 * nombres visibles y la vigencia los resuelve WasiMaki contra su catálogo. Una descripción desconocida produce `SIN_CLASIFICACION`.
 */
export const casos007 = {
  muro: 'Quiero levantar un muro de ladrillo',
  fuga: 'Necesito reparar una fuga de agua debajo del lavadero de mi cocina',
  electrica: 'Hay que dar mantenimiento a la instalación eléctrica',
  multitrabajo: 'Arreglar la tubería, pintar la sala y revisar los enchufes',
  insuficiente: 'Necesito que vengan a reparar',
  sinClasificacion: 'Quiero adiestrar a mi perro',
  inactivas: 'Trabajo en una rama retirada del catálogo',
  homonimo: 'Reparación general de la casa',
  homonimoConPadre: 'Reparación de una pared agrietada',
  equivalentes: 'Gasfitero para la cocina',
  sinResultados: 'Pintar la fachada',
  /** T066: subcategoría propuesta como especialidad; conserva el filtro específico. */
  especialidadSubcategoria: 'Busco un albañil que sepa levantar muros',
} as const;

export const salidas007: Readonly<Record<string, unknown>> = {
  [casos007.muro]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Albañilería', padre: 'Construcción' }] },
  [casos007.fuga]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] },
  [casos007.electrica]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: 'Electricidad' }] },
  [casos007.multitrabajo]: { estado: 'PROPUESTA', sugerencias: [
    { filtro: 'categoria', nombre: 'Plomería' }, { filtro: 'categoria', nombre: 'Pintura' }, { filtro: 'especialidad', nombre: 'Electricidad' }] },
  [casos007.insuficiente]: { estado: 'ACLARACION_NECESARIA' },
  [casos007.sinClasificacion]: { estado: 'SIN_CLASIFICACION' },
  [casos007.inactivas]: { estado: 'PROPUESTA', sugerencias: [
    { filtro: 'categoria', nombre: 'Trabajo retirado' }, { filtro: 'categoria', nombre: 'Trabajo heredado', padre: 'Rama cerrada' }, { filtro: 'categoria', nombre: 'Inexistente' }] },
  [casos007.homonimo]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación' }] },
  [casos007.homonimoConPadre]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'reparacion', padre: 'CONSTRUCCIÓN' }] },
  [casos007.equivalentes]: { estado: 'PROPUESTA', sugerencias: [
    { filtro: 'categoria', nombre: 'Plomería' }, { filtro: 'categoria', nombre: '  PLOMERIA ' }, { filtro: 'especialidad', nombre: 'plomería' }] },
  [casos007.sinResultados]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Pintura' }] },
  [casos007.especialidadSubcategoria]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: 'Albañilería', padre: 'Construcción' }] },
};

export const responderPorCatalogo007 = (texto: string): unknown => salidas007[texto] ?? { estado: 'SIN_CLASIFICACION' };
