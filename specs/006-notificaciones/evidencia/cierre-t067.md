# T067 · Registro de cierre (completada con desviaciones aceptadas)

> **Decisión del Product Owner del 5 de diciembre de 2026.** Se cierra T067 aceptando, **con sus reservas**, dos desviaciones documentadas en `excepciones.md`: **D-609** (se conservan 37 bases temporales) y **D-610** (el recuento de 001–005 se acepta como R1 con reservas; R2 no es reconstruible). Este archivo versionado resume el cierre; el detalle y los registros completos están en `docs/05-gestion/12-inventario-bases-temporales-t067.md`, `docs/05-gestion/13-matriz-recuento-r1-t067.md` y `tecnologia/.local/evidencia/006/` (carpeta local fuera de Git).

## 1. Criterio de T067, componente por componente

| Componente del criterio | Estado | Evidencia |
|---|---|---|
| Resultados de cada suite | **Cumplido** | Registros de `tecnologia/.local/evidencia/006/regresion`, `desarrollo`, `t032`, `t053*`, y `t055-*.log`; resumen en `implementation-status.md` §2 |
| 9 proyectos de Playwright | **Cumplido para la 006** (81/81, Chromium, Firefox y WebKit a 360, 768 y 1366 px, 5 de diciembre). **Con reserva para 003–005:** sus 9 proyectos son de sus propios cierres (72/72 y 126/126); la regresión posterior a la 006 fue solo Chromium en 3 anchos (108/108), no comparable | `implementation-status.md` §2; matriz §3 |
| Recuentos antes y después de 001–005 | **Aceptado como R1, con reservas (D-610).** Comparación **exacta**: 001 y 002 (contrato e integración). Comparación **con reservas**: integración de 003 (831 = 831) y 004 (121 = 121), sin pasada única totalmente verde. 005: evidencia **anterior a los últimos cambios de la 006** y CI posterior **sin desglose por módulo**. Contrato de 003–005, unitarias por módulo y Playwright: **sin comparación posible**. **No existe una comparación completa de 001–005.** **R2 no está satisfecho** (no hay línea base de filas por tabla) | `13-matriz-recuento-r1-t067.md` |
| Verificación de que no quedan bases temporales | **Cumplido con excepción (D-609):** se eliminaron 45 bases (471,1 MiB; 0 fallos) y se conservan 37 | §3 de este archivo; `t067/borrado.log`, `informe-diferencias.md` |
| Carpeta `evidencia/` completa | **Cumplido con este archivo** (la parte voluminosa permanece en `tecnologia/.local/evidencia/006/`, ignorada por Git, como en 001–005) | este archivo |

## 2. Por qué las convenciones permiten cerrar con desviaciones aceptadas

- La constitución del proyecto admite excepciones si se **documentan y aprueban** (`.specify/memory/constitution.md`, Governance), y la Definition of Done exige «tareas marcadas», no ausencia de desviaciones.
- Hay precedente en este repositorio: T080 de la 002 «se cerró administrativamente por excepción» (`docs/05-gestion/04-pruebas.md`), y la 003 (T103, T116) tramita sus excepciones aprobadas con `excepciones.md`.
- Aquí la excepción está documentada (D-609, D-610), la **aprobó el Product Owner por escrito** el 5 de diciembre de 2026 y consta qué criterio no se cumple de forma literal y por qué. La decisión de conservar el grupo A la tomó el PO antes de ejecutar la limpieza; no se aplicó ninguna acción nueva sobre esas bases.
- Lo que el cierre **no** significa: no certifica una comparación completa de 001–005, no satisface R2 y no incluye pruebas nuevas. Las reservas siguen vigentes.

## 3. Bases temporales conservadas (D-609): inventario para futuras revisiones

Condiciones del PO: no eliminarlas, no modificarlas, conservar sus OID y mantener este inventario. Nombre completo = `ayacucho_003_test_` + sufijo. Servidor `ayacucho-003-validacion-postgres-1` (puerto 54331), usuario propietario `ayacucho_validacion_003`. Origen: evidencia T093 de la 003 (`tecnologia/.local/evidencia/003/t093/corrida-1795812359227-d6e6c635/inicio-003.json` y `fin-003.json`; `specs/003-solicitudes-y-cotizaciones/implementation-status.md` §20.4–20.5). Lista completa con tamaños: `tecnologia/.local/evidencia/006/t067/lista-autorizada-propuesta.csv` (SHA-256 `4F52527A233029C14C3D572D3EA13AD7EDBB33B47D18839769BE3362FA4B815F`).

| Sufijo | OID | Creación (UTC) | Tablas |
|---|---|---|---:|
| _1683f6ee83fa46a78f2daf4fa96a643d | 105247 | 2026-11-26 | 0 |
| _220264e947524b46af1da2be5f21282c | 151422 | 2026-11-26 | 36 |
| _fb87961554a947049c844fa82d1f9492 | 165677 | 2026-11-26 | 36 |
| _69d283016d3e449bb8fddf6a38c93988 | 166610 | 2026-11-26 | 36 |
| _6a06a2837d234055958f65ce34354a2e | 167543 | 2026-11-26 | 36 |
| _5cc3033ace4a48fc9754cbffa76e873b | 169087 | 2026-11-26 | 36 |
| _9a0a09b7ad7e4121a8fdbe248ee0f2ae | 169088 | 2026-11-26 | 36 |
| _50d50ce9012f4831a751b3d0c5207b74 | 220892 | 2026-11-27 | 36 |
| _d1a32c1cd4e84aa68d5221e2ff2875e9 | 234205 | 2026-11-27 | 36 |
| _14cf9efb876f4f76abb5d3b978343914 | 256847 | 2026-11-27 | 36 |
| _fd199832918646c59126599593a4c43e | 289729 | 2026-11-27 | 36 |
| _287a060d260c44cbae1541e64a617388 | 290662 | 2026-11-27 | 36 |
| _039a02ccf24f4ba2881fee0f31600ba9 | 296248 | 2026-11-27 | 36 |
| _5f66fa8d3dff4e6d900547b5926a856e | 312087 | 2026-11-27 | 0 |
| _90f4586ae75c4002b65c959004f5b862 | 317026 | 2026-11-27 | 36 |
| _7558f069b658425a93746d8cf1447ef0 | 319825 | 2026-11-27 | 0 |
| _b158b2dd9a78448c87b6f4ec9647b709 | 367575 | 2026-11-27 | 0 |
| _d60b74e5d4fd4408891ba29e774fa911 | 392326 | 2026-11-27 | 36 |
| _a132bba8691c40999a329695ab84281b | 394192 | 2026-11-27 | 36 |
| _4d347b8b83484e089efbb4e939f2cb5c | 396991 | 2026-11-27 | 36 |
| _b9ab918df47d4bb3a316e5a281f47925 | 421488 | 2026-11-27 | 36 |
| _0d8ed944ff5b412c801c5cfae1fc3753 | 460000 | 2026-11-27 | 36 |
| _46b0ec270beb4c72a26125ffb8ec05d2 | 460933 | 2026-11-27 | 36 |
| _b545fcbfde9b4cd888c9097761e1fdd3 | 509021 | 2026-11-27 | 36 |
| _ac1eed317f6544fb87a58f5606b5588b | 534496 | 2026-11-27 | 36 |
| _9a72238c526346f8a57df984813d413e | 597753 | 2026-11-27 | 36 |
| _e41c5fc44897461b9c3506d2bc03d601 | 603350 | 2026-11-27 | 36 |
| _81c732eae98d4ed7b8ef7215492edb6d | 606154 | 2026-11-27 | 36 |
| _6989037c638e4123945c33c1dd42a750 | 670544 | 2026-11-27 | 36 |
| _78174709072148988f43802c4e1c75dd | 716948 | 2026-11-27 | 36 |
| _560d18ae87a24d29b7771093444c4309 | 749033 | 2026-11-27 | 36 |
| _40e1df00d7574cafab7154531b7575c0 | 771761 | 2026-11-27 | 37 |
| _0752fa6f348840e396ec31f5c209651a | 771760 | 2026-11-27 | 36 |
| _d7091d27efd6454ea3ae2758674ba52a | 773635 | 2026-11-27 | 36 |
| _b2d2168d8afe40ca90196154a42ed87b | 774581 | 2026-11-27 | 36 |
| _23c9005ad9c84317baffa98f5130ec26 | 776451 | 2026-11-27 | 37 |
| _9b7654b191f2459092964cfc643e9cf9 | 779342 | 2026-11-27 | 36 |

Total: 37 bases, ≈ 358 MB. Verificadas tras la limpieza del 5 de diciembre de 2026: las 37 existen con el mismo OID y 0 conexiones.

## 4. Pendientes que este cierre no resuelve

Ver `implementation-status.md` §4: CI de la 006 no ejecutada en GitHub tras los últimos cambios; T050 sin revisión humana a 360 px ni celular físico; T058 sin revisor distinto; PR15 solo verificada en local. Los cambios de T053, T032, Swagger y estos documentos siguen **sin commit**.