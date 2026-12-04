module.exports = {
  forbidden: [
    { name: 'dominio-sin-otro-modulo', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/dominio/' }, to: { path: '(^|/)modulos/', pathNot: '(^|/)modulos/$2/' } },
    { name: 'puertos-usuarios-sin-persistencia', severity: 'error', from: { path: '/modulos/usuarios-acceso/aplicacion/puertos/' }, to: { path: 'node_modules/(?:typeorm|pg)(/|$)|/infraestructura/' } },
    { name: 'capas-puras-sin-http', severity: 'error', from: { path: '/dominio/|frontend/src/features/.*/(?:modelos|aplicacion)/' }, to: { path: '^(?:node:)?https?$|node_modules/(?:undici|node-fetch|axios)(/|$)' } },
    { name: 'dominio-sin-detalles', severity: 'error', from: { path: '/dominio/' }, to: { path: 'node_modules|/infraestructura/|/presentacion/|/composicion/|/aplicacion/|/modulos/notificaciones/', pathNot: '/modulos/notificaciones/dominio/' } },
    // 006: el dominio de Notificaciones puede usar su propio dominio; ningún otro módulo conoce nada de Notificaciones salvo su api-publica.
    { name: 'modulos-006-exponen-solo-api-publica', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/' }, to: { path: '(^|/)modulos/notificaciones/(?!api-publica\\.)', pathNot: '(^|/)modulos/$2/' } },
    { name: 'aplicacion-sin-implementaciones', severity: 'error', from: { path: '/aplicacion/' }, to: { path: '/infraestructura/|/presentacion/|/composicion/|node_modules/(?:@nestjs|typeorm|react|express|nodemailer|@aws-sdk)' } },
    { name: 'frontend-puro', severity: 'error', from: { path: 'frontend/src/features/.*/(?:modelos|aplicacion)/' }, to: { path: 'node_modules/(?:react|axios)|/infraestructura/|/presentacion/' } },
    { name: 'usuarios-no-importa-notificaciones-privadas', severity: 'error', from: { path: '/modulos/usuarios-acceso/' }, to: { path: '/modulos/notificaciones/(?!api-publica\\.)' } },
    { name: 'notificaciones-no-importa-usuarios-privados', severity: 'error', from: { path: '/modulos/notificaciones/' }, to: { path: '/modulos/usuarios-acceso/(?!api-publica\\.)' } },
    { name: 'puertos-002-sin-persistencia', severity: 'error', from: { path: '/modulos/(?:prestadores|catalogo|administracion)/aplicacion/puertos/' }, to: { path: 'node_modules/(?:typeorm|pg|redis|@redis)(/|$)|/infraestructura/' } },
    { name: 'modulos-002-consumen-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/(prestadores|catalogo|administracion)/' }, to: { path: '(^|/)modulos/[^/]+/', pathNot: '(^|/)modulos/(?:$2/|[^/]+/api-publica\\.)' } },
    { name: 'modulos-002-exponen-solo-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/' }, to: { path: '(^|/)modulos/(?:prestadores|catalogo|administracion)/(?!api-publica\\.)', pathNot: '(^|/)modulos/$2/' } },
    // 003: Solicitudes y Cotizaciones consumen a otros módulos solo mediante su api-publica y se exponen solo mediante la suya. Las reglas genéricas de
    // dominio y aplicación (dominio-sin-otro-modulo, dominio-sin-detalles, aplicacion-sin-implementaciones) ya los cubren. Solicitudes no conoce a Cotizaciones:
    // los interesados de una solicitud llegan por un puerto de salida cuyo adaptador vive en composicion.
    { name: 'modulos-003-consumen-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/(solicitudes|cotizaciones)/' }, to: { path: '(^|/)modulos/[^/]+/', pathNot: '(^|/)modulos/(?:$2/|[^/]+/api-publica\\.)' } },
    { name: 'modulos-003-exponen-solo-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/' }, to: { path: '(^|/)modulos/(?:solicitudes|cotizaciones)/(?!api-publica\\.)', pathNot: '(^|/)modulos/$2/' } },
    { name: 'solicitudes-sin-cotizaciones', severity: 'error', from: { path: '(^|/)modulos/solicitudes/' }, to: { path: '(^|/)modulos/cotizaciones/' } },
    // 004: Contrataciones consume a otros módulos solo mediante su api-publica, se expone solo mediante la suya, y ni Solicitudes ni Cotizaciones la conocen: el retiro de
    // la selección al editar o cerrar una solicitud llega por un puerto de salida de Solicitudes cuyo adaptador vive en composicion.
    { name: 'modulos-004-consumen-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/contrataciones/' }, to: { path: '(^|/)modulos/[^/]+/', pathNot: '(^|/)modulos/(?:contrataciones/|[^/]+/api-publica\.)' } },
    { name: 'modulos-004-exponen-solo-api-publica', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/' }, to: { path: '(^|/)modulos/contrataciones/(?!api-publica\.)', pathNot: '(^|/)modulos/$2/' } },
    { name: 'modulos-003-sin-contrataciones', severity: 'error', from: { path: '(^|/)modulos/(solicitudes|cotizaciones)/' }, to: { path: '(^|/)modulos/contrataciones/' } },
    // 005: Seguimiento consume a otros módulos solo mediante su api-publica y se expone solo mediante la suya; Contrataciones, Solicitudes y Cotizaciones no la conocen (la coordinación va por puertos públicos).
    { name: 'modulos-005-consumen-apis-publicas', severity: 'error', from: { path: '(^|/)modulos/seguimiento/' }, to: { path: '(^|/)modulos/[^/]+/', pathNot: '(^|/)modulos/(?:seguimiento/|[^/]+/api-publica\.)' } },
    { name: 'modulos-005-exponen-solo-api-publica', severity: 'error', from: { path: '(^|/)modulos/([^/]+)/' }, to: { path: '(^|/)modulos/seguimiento/(?!api-publica\.)', pathNot: '(^|/)modulos/$2/' } },
    { name: 'modulos-005-sin-dependientes-de-seguimiento', severity: 'error', from: { path: '(^|/)modulos/(solicitudes|cotizaciones|contrataciones)/' }, to: { path: '(^|/)modulos/seguimiento/' } },
    { name: 'sin-ciclos', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: { doNotFollow: { path: 'node_modules' }, tsPreCompilationDeps: true, tsConfig: { fileName: 'tsconfig.json' }, enhancedResolveOptions: { conditionNames: ['import', 'node', 'default'], exportsFields: ['exports'] } },
};
