/**
 * Token del puerto `SeleccionPendiente` de Solicitudes (004). Vive aparte para que la composición de Solicitudes pueda inyectarlo de forma opcional sin importar la de
 * Contrataciones: sin la 004 no hay proveedor y Solicitudes se comporta exactamente como en la 003.
 */
export const SELECCION_PENDIENTE_004 = Symbol('Puerto de selección pendiente de Solicitudes (004)');
