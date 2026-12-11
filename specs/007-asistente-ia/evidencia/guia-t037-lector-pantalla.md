# Guía T037 · Observación con lector de pantalla del asistente de búsqueda (CA-IA-15)

Esta guía es para la persona que valida. Las pruebas automatizadas de `accesibilidad.spec.ts` (27/27) comprueban el teclado, el foco, las etiquetas, las regiones vivas y el desborde. Lo que no pueden comprobar es **qué anuncia de verdad un lector de pantalla**. T037 se completa solo con esta observación humana registrada.

- **Plantilla de registro:** `tecnologia/.local/evidencia/007/t037-observacion-lector.md`.
- **Tiempo estimado:** de 20 a 30 minutos por combinación.

## 1. Antes de empezar

| Requisito | Cómo comprobarlo |
| --- | --- |
| **Hacerlo antes del 16 de diciembre de 2026** | La CA local de validación (`CN=Ayacucho Validacion Local CA`) vence ese día. Después, los navegadores rechazarán `https://localhost:8457` hasta que se regenere, y eso requiere autorizarlo aparte. El lanzador muestra los días que quedan. |
| PostgreSQL aislado de la 007 en ejecución | `docker ps --filter label=wasimaki.validacion=007` muestra un contenedor. El lanzador no inicia contenedores. |
| NVDA instalado | NVDA → Ayuda → Acerca de. Anote la versión. |
| Chrome, Firefox y Edge actualizados | `chrome://version`, `about:support` y `edge://version`. Anote las versiones. |
| Narrador | Viene con Windows. Anote la versión de Windows con `winver`. |
| Firefox confía en la CA de Windows | En `about:config`, `security.enterprise_roots.enabled` debe estar en `true`. Si el navegador avisa de un certificado no válido, **no acepte la excepción**: detenga la sesión y avíseme. |

### Configuración recomendada de los lectores

- **NVDA:**
  - Active NVDA → Herramientas → **Visor de voz**, que muestra en una ventana el texto exacto que se anuncia. Se puede copiar como evidencia.
  - Tecla NVDA: Insert o Bloq Mayús.
  - NVDA+Espacio alterna entre modo exploración y modo foco.
  - NVDA+Tab repite el elemento enfocado.
- **Narrador:**
  - Ctrl+Win+Enter lo inicia y lo detiene.
  - Tecla Narrador: Bloq Mayús o Insert.
  - Narrador+Espacio alterna el modo de examen.
  - Para tener una transcripción, en Configuración → Accesibilidad → Narrador active «Mostrar subtítulos», o anote a mano lo que oye.
- **En los tres casos:** use solo el teclado durante los pasos. El ratón invalida la observación del recorrido.

## 2. Arrancar el entorno simulado

Desde PowerShell, en `tecnologia/frontend`:

```powershell
$env:PATH = "..\.local\toolchain\node_modules\node\bin;" + $env:PATH
node scripts/observar-asistencia-007.mjs
```

El lanzador compila la web con la asistencia activada y levanta la API con el **intérprete simulado**: sin Gemini y sin red externa. Usa una base desechable del PostgreSQL de la 007 y muestra:
- la **cuenta cliente ficticia**;
- la **contraseña ficticia de esta sesión**, que no se guarda en ningún archivo.

Deje esa ventana abierta. Al terminar, pulse **Enter** en ella: se detiene y borra la base.

Las respuestas del simulador dependen del texto exacto. Copie las descripciones de la tabla del paso correspondiente, porque otro texto produce «sin clasificación».

## 3. Combinaciones

| Combinación | Ancho | Obligatoria |
| --- | --- | --- |
| NVDA + Firefox | 1366 y 360 | Sí |
| NVDA + Chrome | 1366 y 360 | Sí |
| Narrador + Edge | 1366 y 360 | Sí |
| VoiceOver + Safari | 1366 y 360 | Solo si dispone de un Mac o iPhone en la misma red. **En este equipo Windows no hay entorno compatible**: WebKit para Windows de Playwright no tiene lector de pantalla. Si no se hace, registre «no aplica en este entorno». |

**Cómo fijar el ancho:**
- **1366:** ventana maximizada en una pantalla de 1366 px, o ventana de unos 1366 px de ancho con zoom al 100 %.
- **360:** abra las herramientas de desarrollo y active la vista adaptable con Ctrl+Mayús+M.
  - Chrome y Edge: dispositivo «Responsive», 360 × 800.
  - Firefox: 360 × 800.

  Después devuelva el foco a la página con F6 o un clic en la barra de direcciones y Tab. El clic solo sirve para colocar el foco, no forma parte del recorrido.

## 4. Pasos y resultados esperados

Para empezar, inicie sesión con la cuenta cliente ficticia en `https://localhost:8457/acceso` y abra «Buscar». En cada paso anote **C** (cumple), **F** (fallo) u **O** (observación sin fallo) y copie lo que anunció el lector.

| Paso | Acción (solo teclado) | Debe anunciarse o percibirse | Es fallo si… |
| --- | --- | --- | --- |
| P1 · Llegar al panel | Tab desde el principio de la página hasta el campo de descripción | Región «Describa lo que necesita» y la marca «Opcional»; campo «Descripción del trabajo», editable. Como descripción: el aviso «Al pedir una sugerencia, su descripción se envía a un servicio externo…» y «500 caracteres disponibles». Indicador de foco visible. | El campo no tiene nombre, falta el aviso de envío, el foco no se ve o no se llega al campo con Tab |
| P2 · Bloqueo de privacidad | Escriba `Coordinar con Rosa para pintar la fachada`. Tab hasta «Sugerir clasificación» y Enter | Se anuncia **sin que usted haga nada** la alerta «Su descripción parece incluir datos personales…», con «No incluya:» y cinco tipos: nombres y apellidos, teléfonos o números de celular, direcciones exactas, correos electrónicos y documentos de identidad, más un ejemplo. El foco vuelve al campo, que se anuncia como **no válido** y con la guía como descripción. | La alerta no se lee sola, se lee «Rosa» dentro de la alerta (leer el texto que usted escribió en el campo sí es correcto), el foco se pierde o el campo no se anuncia como no válido |
| P3 · Corregir | Ctrl+A y escriba `Pintar la fachada`. Después NVDA+Tab (o Narrador+Tab) | El campo ya **no** se anuncia como no válido. No aparece ninguna sugerencia nueva hasta pulsar el botón. | Sigue anunciándose como no válido o se envía algo sin pulsar el botón |
| P4 · Nueva sugerencia y aplicación | Tab hasta «Sugerir clasificación» y Enter. Tab hasta la opción y luego hasta «Aplicar a la búsqueda», y Enter | «Hay una clasificación sugerida.», con el foco todavía en el botón. Opción «Pintura», tipo «Categoría», marcada. Tras aplicar, la búsqueda cambia. Con estos datos ficticios no hay oferta de pintura, así que debe percibirse el mensaje de búsqueda sin coincidencias. | No se anuncia la sugerencia, el foco salta a otro sitio o no se percibe el cambio de resultados ni el mensaje sin coincidencias |
| P5 · Espera | Seleccione el campo, escriba `Revisar con calma las goteras del techo` y Enter en «Sugerir clasificación». Pulse NVDA+Tab enseguida | Mientras espera (unos 4 s): el botón se anuncia como «Preparando sugerencia…», no disponible o atenuado, **sin perder el foco**, y se anuncia «Preparando una sugerencia. Mientras tanto, puede seguir usando los filtros.». Después: «Hay una clasificación sugerida.» | El foco se pierde, no se anuncia la espera ni el resultado, o el botón vuelve a enviar al pulsarlo de nuevo |
| P6 · Varias alternativas | Escriba `Arreglar la tubería, pintar la sala y revisar los enchufes` y Enter. Tab hasta «Aplicar a la búsqueda» **sin elegir** y Enter. Luego Mayús+Tab hasta el grupo, elija con flechas o Espacio y aplique | «Hay 3 clasificaciones sugeridas. Elija una.» y el grupo «Clasificación sugerida» con tres opciones y su tipo. Al aplicar sin elegir debe percibirse «Elija una de las clasificaciones sugeridas.»; anote si se anunció solo o si lo encontró al volver al grupo. Después, la aplicación funciona. | No se puede elegir con el teclado, el error no es perceptible de ningún modo o se aplica sin elección |
| P7 · Falta de detalle | Escriba `Necesito que vengan a reparar` y Enter | Se anuncia «Indique qué trabajo necesita…» | No se anuncia nada |
| P8 · Filtros manuales | Repita la espera de P5 y, durante ella, Tab hasta «Usar los filtros» o hasta los filtros (zona, disponibilidad) y cambie uno | Los filtros se pueden usar durante la espera, el aviso y la corrección. | Un filtro queda bloqueado o el foco queda atrapado en el panel |
| P9 · Presentación (vista) | En cada paso, a 360 y 1366 | Sin desplazamiento horizontal general, sin textos ni controles superpuestos y con el foco siempre visible | Hay desplazamiento horizontal, solapes o el foco no se ve |

## 5. Cómo clasificar lo que encuentre

| Gravedad | Criterio | Efecto en T037 |
| --- | --- | --- |
| **Bloqueante** | No se puede completar la tarea con lector y teclado: control inalcanzable o sin nombre, alerta de privacidad no perceptible, foco perdido o el lector repite el dato detectado dentro de la alerta | T037 no se aprueba. Se corrige y se repite la combinación afectada. |
| **Grave** | La tarea se completa, pero falta información necesaria: un estado o error que no se percibe salvo buscándolo a ciegas, o un anuncio engañoso | T037 no se aprueba hasta corregirlo o hasta que el PO acepte el riesgo de forma explícita. |
| **Menor** | Verbosidad, anuncio duplicado u orden mejorable | Se registra; no bloquea. |
| **Observación** | Diferencia entre lectores sin efecto en la tarea | Se registra. |

T037 se aprueba cuando las **seis observaciones obligatorias** (3 combinaciones × 2 anchos) están completas y **sin hallazgos bloqueantes ni graves**.

## 6. Cómo registrar y entregar

1. Rellene la plantilla `tecnologia/.local/evidencia/007/t037-observacion-lector.md`: una sección por combinación y ancho, con las versiones, el resultado de P1–P9 y la transcripción del visor de voz o de los subtítulos.
2. Use solo los textos ficticios de esta guía. **No copie la contraseña** ni capturas donde aparezca. Si hace capturas, guárdelas en `tecnologia/.local/evidencia/007/t037-capturas/`.
3. Para cada fallo, anote el paso, la combinación, lo que se esperaba, lo que ocurrió y la gravedad.
4. Al terminar, avíseme. Yo revisaré que el registro esté completo, corregiré los fallos y repetiré las regresiones necesarias. T037 se marcará como completada solo con su registro firmado.
