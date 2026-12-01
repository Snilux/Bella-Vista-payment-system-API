# Despliegue de pruebas (Railway + APK)

Ambiente **solo para pruebas**: la API en Railway con datos de demostración y un APK de Android que apunta a ella. Nunca guarde aquí datos reales: las cuentas de prueba comparten una contraseña y la URL es pública.

| Qué | Dónde |
|---|---|
| Proyecto de Railway | `agua-bella-vista-pruebas` (ambiente `production` de Railway, el único) |
| API | https://api-production-6b171b68.up.railway.app (`/health` responde `{"status":"ok","database":"ok"}`) |
| Base de datos | Servicio `Postgres`, imagen `ghcr.io/railwayapp-templates/postgres-ssl:16`, **sin acceso público** (sin proxy TCP); la API entra por la red privada `postgres.railway.internal` |
| Proyecto de Expo | `@velgrynd/agua-bella-vista`, perfil `preview` de `apps/mobile/eas.json` |

## Lo que necesita en su equipo (o en el Dev Container)

- **CLI de Railway** con sesión iniciada: `npx @railway/cli login` (en el contenedor sin navegador: `npx @railway/cli login --browserless`). Verifique con `npx @railway/cli whoami`. Desde la raíz del repositorio, `npx @railway/cli link` liga la carpeta al proyecto si todavía no lo está.
- **`~/.expo-token`**: token de acceso de Expo (expo.dev → Account settings → Access tokens), con permisos 600. Se pasa a EAS como `EXPO_TOKEN="$(cat ~/.expo-token)"` y nunca se imprime.
- **`~/.agua-demo-password`**: contraseña de las cuentas de prueba (permisos 600). Para verla: `cat ~/.agua-demo-password`. No la pegue en issues, commits ni chats.

En los comandos siguientes, `railway` es `npx @railway/cli` si no la tiene instalada.

## Variables del servicio `api`

Ninguna se versiona; viven en Railway (`railway variables --service api`). Las marcadas como secreto se generaron al azar dentro del mismo comando que las guardó, sin mostrarlas.

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` (el de la imagen) |
| `PORT`, `API_PORT` | `3000`: `PORT` es el puerto al que Railway envía el tráfico y la verificación de salud; `API_PORT`, el que escucha la API |
| `TZ`, `LOG_LEVEL` | `UTC`, `info` |
| `TRUST_PROXY` | `1` (el proxy HTTPS de Railway, para que el límite de intentos de inicio de sesión vea la IP real) |
| `DATABASE_URL_MIGRATIONS` | `${{Postgres.DATABASE_URL}}`: el dueño (`postgres`), solo para las migraciones |
| `AGUA_API_DB_PASSWORD` | Secreto (64 caracteres hexadecimales) |
| `DATABASE_URL` | `postgresql://agua_api:${{AGUA_API_DB_PASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}` |
| `JWT_ACCESS_SECRET` | Secreto (64 caracteres hexadecimales) |
| `ARRANQUE_JSON` | Contenido del archivo de arranque (D-27) con datos ficticios, en una línea |
| `SEED_DEMO` | `true`: solo en este ambiente. Permite que `db:seed:dev` y `db:seed:demo` corran con `NODE_ENV=production` |
| `DEMO_PASSWORD` | Secreto: la de `~/.agua-demo-password` |

Para cambiar un secreto sin mostrarlo, genérelo dentro del comando que lo guarda, por ejemplo:

```bash
railway variables --service api --set "JWT_ACCESS_SECRET=$(openssl rand -hex 32)" >/dev/null
```

Cambiar `AGUA_API_DB_PASSWORD` es seguro: el paso de migraciones de cada despliegue le asigna a `agua_api` la contraseña de `DATABASE_URL`. Cambiar `JWT_ACCESS_SECRET` cierra todas las sesiones.

## Configuración del servicio `api`

Está guardada en el servicio de Railway, **no** en un `railway.json`: Railway ignoró ese archivo en los despliegues con `railway up` y además lo retira (Config as Code deja de funcionar el 2027-01-01). Si recrea el servicio, vuelva a poner en Settings:

| Ajuste | Valor |
|---|---|
| Dockerfile Path | `apps/api/Dockerfile` (se construye la última etapa, `prod`) |
| Pre-deploy Command | el de abajo |
| Healthcheck Path / Timeout | `/health` / 60 s |
| Restart Policy | On failure, 5 intentos |
| Networking | dominio público hacia el puerto 3000 |

Comando previo al despliegue (corre en la imagen, dentro de la red privada, antes de pasar el tráfico al despliegue nuevo; si falla, el despliegue se detiene y sigue el anterior):

```sh
sh -c 'set -e; node dist/db/migrate-cli.js; if [ -n "$ARRANQUE_JSON" ]; then printf "%s" "$ARRANQUE_JSON" > /tmp/arranque.json; node dist/db/seed/seed-cli.js /tmp/arranque.json; fi; if [ "$SEED_DEMO" = true ]; then node dist/db/seed/dev-cli.js; node dist/db/seed/demo-cli.js; fi'
```

En cada despliegue, entonces:

1. **Migraciones** (`migrate-cli`): aplica las pendientes como `postgres` (crea `unaccent`, `pg_trgm`, `btree_gist` y el rol `agua_api`) y le pone a `agua_api` la contraseña de `DATABASE_URL`.
2. **Arranque inicial** (`seed-cli`, D-27): solo la primera vez; si ya hay superadministrador, no hace nada.
3. **Datos de prueba** (solo con `SEED_DEMO=true`): `dev-cli` carga los datos de desarrollo si no hay secciones y le asigna `DEMO_PASSWORD` al superadministrador; `demo-cli` carga los datos ampliados una sola vez (tiene marcador).

> El primer despliegue deja en el log la contraseña temporal del superadministrador que imprime el arranque. No sirve: segundos después `dev-cli` le asigna `DEMO_PASSWORD`. `DEMO_PASSWORD` nunca se imprime; los seeds escriben «la de DEMO_PASSWORD».

**Caché del Dockerfile.** Railway exige que el `id` de los `--mount=type=cache` empiece con `s/<id del servicio>-`. `apps/api/Dockerfile` lleva el id del servicio `api` actual (`13625e00-…`). Si recrea el servicio, cambie ese id por el nuevo (Settings → Service ID); en local da igual, es solo el nombre de la caché.

## Redesplegar la API

Desde la raíz del repositorio, con los cambios que quiera probar (sube la carpeta tal como está, respetando `.gitignore`; no hace falta hacer commit ni push):

```bash
railway up --service api --ci
```

Al terminar, compruebe:

```bash
curl https://api-production-6b171b68.up.railway.app/health
railway logs --service api            # log de la API y del paso previo
```

Si agregó una migración, se aplica sola en el paso previo. Cambiar una variable con `railway variables --set` (sin `--skip-deploys`) también redespliega.

## Empezar con datos nuevos

Los seeds no repiten datos, así que para volver al estado inicial hay que vaciar la base: en Railway, servicio `Postgres` → Settings → Volume → **Wipe volume** (borra todo; es irreversible). Después redespliegue la API (`railway up --service api --ci`): el paso previo vuelve a migrar, arrancar y cargar los datos de prueba con la `DEMO_PASSWORD` vigente.

Cambiar `DEMO_PASSWORD` sin vaciar la base solo cambia la del superadministrador (`dev-cli` se la reasigna en cada despliegue); las demás cuentas conservan la anterior. Para cambiarla en todas, genérela de nuevo y vacíe la base:

```bash
(umask 077; openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 20 > ~/.agua-demo-password)
railway variables --service api --skip-deploys --set "DEMO_PASSWORD=$(cat ~/.agua-demo-password)" >/dev/null
```

## Acceso a la base

Postgres no tiene proxy TCP: solo se alcanza desde la red privada del proyecto. Si alguna vez necesita entrar desde fuera (por ejemplo, para revisar algo con `psql`), cree el proxy en Postgres → Settings → Networking → TCP Proxy, úselo y **bórrelo al terminar**.

## Recompilar el APK

`apps/mobile/eas.json`, perfil `preview`: APK de distribución interna (se instala sin tienda) con `EXPO_PUBLIC_API_URL` apuntando a la API de pruebas. Esa URL queda **dentro** del APK al compilar: si cambia el dominio, actualícela en `eas.json` y recompile.

```bash
cd apps/mobile
EXPO_TOKEN="$(cat ~/.expo-token)" npx -y eas-cli@27.10.0 build -p android --profile preview --non-interactive --wait
```

EAS sube el repositorio (respetando `.gitignore`), instala con Node 24.22.3 y pnpm 12.18.0 y al final imprime el enlace del APK (tarda unos minutos; con `--json` lo deja en `artifacts.buildUrl`). También aparece en https://expo.dev/accounts/velgrynd/projects/agua-bella-vista/builds. La firma la guarda EAS (keystore administrada), así que cada APK nuevo se instala encima del anterior.

- **Versión de pnpm:** el perfil fija `"pnpm"` con la misma versión que `packageManager` en el `package.json` de la raíz; si la cambia allí, cámbiela también en `eas.json`. No agregue `"corepack": true`: corepack crea su propio `pnpm` y EAS no puede instalar el suyo encima (el build falla con `EEXIST … /bin/pnpm`).
- **Versión de la app:** `appVersionSource` es `local`: la versión es la de `app.json` (`expo.version`). Súbala si quiere distinguir un APK de otro.
- **Si falla:** el enlace «See logs» de la salida lleva al log de cada fase en expo.dev.

Para instalarlo: abra el enlace en el teléfono Android, descargue el APK y permita «instalar apps de origen desconocido» para el navegador.

## Cuentas de prueba

Todas usan la contraseña de `~/.agua-demo-password` y no piden cambiarla. Los datos que traen están descritos en el README («Cuentas de desarrollo» y «Datos de prueba ampliados»).

| Usuario | Cargo | Manzana |
|---|---|---|
| `admin` | Superadministrador | — |
| `presidente` | Presidente | — |
| `tesorero` | Tesorero | — |
| `secretario` | Secretario | — |
| `vocal` | Vocal | — |
| `jm.s1m01` | Jefe de manzana | S1-M01 |
| `jm.s1m02` | Jefe de manzana | S1-M02 |
| `jm.s2m01` | Jefe de manzana | S2-M01 |

Tras 5 intentos fallidos una cuenta se bloquea 15 minutos (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_MINUTES`).
