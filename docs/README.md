# Documentación

Resumen del análisis (Fase 1), del diseño (Fase 2) y del plan de implementación (Fase 3) necesario para programar la API. La versión completa y vigente está en Notion; si algo no coincide, manda Notion y hay que actualizar estos archivos.

**Antes de cada bloque, revisa 3.1 Plan de implementación en Notion; si difiere de `docs/`, manda Notion** (y se actualiza `docs/` en un commit `docs` aparte).

| Archivo                            | Contenido                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| [decisiones.md](decisiones.md)     | Reglas de negocio confirmadas por el comité (D-01 a D-26). **Leer primero.** |
| [modelo-datos.md](modelo-datos.md) | Tablas, columnas, restricciones y vistas de PostgreSQL                       |
| [api.md](api.md)                   | Convenciones, endpoints, permisos y códigos de error                         |
| [estructura.md](estructura.md)     | Cómo se organiza un módulo, convenciones de código y plan de implementación (bloques de BD y pasos de la API) |
| [glosario.md](glosario.md)         | Traducción español → inglés de módulos, tablas, columnas y enums para el código |
| [despliegue-pruebas.md](despliegue-pruebas.md) | Ambiente de pruebas en Railway y APK con EAS: variables, redespliegue y recompilación |

## Arranque inicial (D-27)

El sistema se inicializa **una sola vez**, con las migraciones ya aplicadas:

1. Copia `arranque.example.json` a `arranque.json` en la raíz del repositorio y llénalo con los datos reales (superadministrador, acuerdo de la junta y presidente, tesorero y secretario con su fecha de inicio). `arranque.json` no se versiona.
2. Ejecuta `pnpm db:seed` (o `pnpm db:seed ruta/al/archivo.json`). En una transacción crea la cuenta del superadministrador, el acuerdo de elección, las asignaciones de presidente, tesorero y secretario **autorizadas por arranque**, la caja del comité, las categorías de gasto y los conceptos sin importe, con registros técnicos en la bitácora.
3. Anota la **contraseña temporal** que imprime: se muestra una sola vez, no se guarda y debe cambiarse al entrar. Las cuentas de presidente, tesorero y secretario las crea después el superadministrador desde la app.

Si ya existe un superadministrador, `pnpm db:seed` no hace nada y lo informa. En producción (sin `tsx`) se ejecuta con `node dist/db/seed/seed-cli.js` desde `apps/api`.

`pnpm db:seed:dev` carga datos de prueba encima del arranque (secciones, manzanas, jefes con cuenta, homónimos, tomas con varias familias, tarifas históricas y algunos pagos) e imprime las cuentas de desarrollo y su contraseña. También le asigna esa contraseña al superadministrador del arranque, sin obligar a cambiarla, cada vez que se ejecuta (aunque los datos ya existan), para que todos los cargos entren con una contraseña conocida (ver «Cuentas de desarrollo» en el README de la raíz). Se niega a correr con `NODE_ENV=production` (salvo con `SEED_DEMO=true`, que marca un ambiente solo de pruebas, ver [despliegue-pruebas.md](despliegue-pruebas.md)) o sin arranque previo; si ya hay secciones registradas, no carga datos.

## Documentos en Notion

- Proyecto: Sistema de cobro de agua-Bella Vista — https://app.notion.com/p/404088c27ae0800a8f58db8b91f584c9
- 1.1 Requerimientos funcionales y no funcionales — https://app.notion.com/p/405088c27ae08107b42ac6153f224386
- 1.2 Historias de usuario — https://app.notion.com/p/405088c27ae081489db2f3c88473b6a1
- 1.3 Casos de uso — https://app.notion.com/p/405088c27ae081e38effc7e90ea9106e
- 2.1 Arquitectura — https://app.notion.com/p/405088c27ae081569ea4fd515b1a6858
- 2.2 Modelo de datos — https://app.notion.com/p/405088c27ae081e5952aee5d462fdcb5
- 2.3 Contrato de API — https://app.notion.com/p/405088c27ae0813da0bfd664dc026068
- 3.1 Plan de implementación — https://app.notion.com/p/417088c27ae0815b89bcf1c5577b1755
- Diseño en Figma — https://www.figma.com/design/O3K6EY21ZnlCkMPohvvaJp

## Glosario

- **Toma:** conexión física instalada; pertenece a una manzana.
- **Unidad (en pantalla, "familia"):** hogar que paga una mensualidad completa; ligada a una toma. Una toma puede tener varias.
- **Caja:** efectivo bajo custodia: de manzana (jefe), del comité (tesorero) o de apoyo (miembro del comité que cobra en apoyo). Su saldo se calcula, nunca se edita.
- **Ciclo de adeudo:** desde que una unidad junta 4 mensualidades vencidas hasta que queda sin vencidas; mientras dura, cada vencida paga el doble.
- **Corte:** cierre mensual de una caja: saldo esperado, efectivo contado y diferencia.
- **Distintivo:** dato que diferencia a dos personas con el mismo nombre.
- Roles: **SA** superadministrador, **PRE** presidente, **TES** tesorero, **SEC** secretario, **VOC** vocal, **JM** jefe de manzana.
