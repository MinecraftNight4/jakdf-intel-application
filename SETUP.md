# Activity de Discord: puesta en marcha (paso a paso)

Este es un repositorio **independiente** del bot. Lo unico que toma del bot son las fuentes y los colores de prefijos (`npm run sync`). La lista de unidades, sus iconos, el calendario, los créditos y el changelog se leen del repositorio `jakdf-backup-data`.

Una Activity es una página web que Discord muestra dentro de un iframe. Este repositorio contiene:

| Carpeta | Qué es |
|---|---|
| `src/`, `index.html` | La página (lo que ve el usuario) |
| `api/` | 2 funciones de servidor: `token.js` (login) y `profile.js` (leer/guardar perfiles en Turso) |
| `shared/` | Los codecs (perfil y squadcode) en JavaScript, idénticos a los de Python |
| `public/` | Fuentes y colores de prefijos copiados del bot (`npm run sync`) |
| `test/vectors.json` | Codigos generados por Python para comprobar que los codecs coinciden (se regenera desde el repo del bot) |

## 0. Requisitos
- **Node.js LTS** (https://nodejs.org) y una cuenta gratuita de **Vercel** (https://vercel.com) conectada a tu GitHub.
- La base de Turso que ya usa el bot (URL + token).

## 1. Preparar el proyecto en tu PC
Con el repo del bot clonado en una carpeta vecina (por ejemplo `../intel-jakdf-service`):
```
npm install
npm test                                  # debe decir "OK: ... iguales a Python"
npm run sync -- ../intel-jakdf-service    # copia fuentes y prefix_colors.json a public/
```
Haz commit de **todo**, incluido `package-lock.json` y `public/` (pero no `.env` ni `node_modules`, ya están ignorados) y súbelo a tu repo nuevo de GitHub.

**Datos remotos (URL Mappings, obligatorio):** Discord bloquea dominios externos dentro de la Activity. En el Developer Portal → tu aplicación → Activities → **URL Mappings** añade:

| Prefix | Target |
|---|---|
| `/gh` | `raw.githubusercontent.com` |
| `/cdn` | `cdn.jsdelivr.net` |
| `/tw` | `pbs.twimg.com` |
| `/kj8` | `asset.kj8-thegame.com` |
| `/tv` | `video.twimg.com` |
| `/pfp` | `avatar-cyan.vercel.app` |

`/tw` y `/kj8` sirven las imagenes de las noticias y del calendario (`icon` / `article_logo` de `last.json` y `date.json`, que ahora son URL
y no base64): las de tweets vienen de `pbs.twimg.com` y las de las noticias oficiales de `asset.kj8-thegame.com`. Cada Prefix va solo con `/` delante
(sin barra final) y cada Target sin `https://`.
`/tw`, `/kj8` y `/tv` tambien sirven las imagenes y videos del carrusel y de los articulos: ya no pasan por ninguna funcion del servidor (`/api/media` se quito porque agoto la cuota de Vercel).
`/pfp` sirve las fotos de perfil de la API de terceros (`https://avatar-cyan.vercel.app/api/pfp/<id de Discord>/image`; la Activity pide `/.proxy/pfp/api/pfp/<id>/image`). Si falta el mapping o la API falla, se usa el avatar de Discord por hash, luego el avatar por defecto y, por último, la inicial del nombre. El proxy conserva el `?Expires=...&Signature=...` de las URL firmadas.

La Activity pide `/.proxy/gh/...` (manifiestos `manifest/manifest_character.json`, `manifest_weapon.json`, `manifest_unipart.json`, date.json, last.json, créditos, changelog) y `/.proxy/cdn/...` (iconos `asset/character|weapon|unipart/{uuid}.png`). Sin esto verás el error "Couldn't load the units list".
**Cuando cambie un formato de codigo del bot** (perfil o squadcode), ejecuta en el repo del bot `python tools/gen_codec_vectors.py <ruta>/test/vectors.json` y corre `npm test` aqui: si falla, los codecs de `shared/` hay que actualizarlos.

## 2. Discord Developer Portal  (https://discord.com/developers/applications)
Usa **la misma aplicación del bot**.
1. **Installation** → Installation Contexts: marca *User Install* y *Guild Install*.
2. **OAuth2** → Redirects: añade `https://127.0.0.1` (es solo un marcador; el SDK hace la redirección) y guarda.
3. En **OAuth2** copia el **Client ID** y pulsa *Reset Secret* para ver el **Client Secret**. El secret es como una contraseña: solo irá a Vercel.
4. **Activities → Settings** → activa *Enable Activities*. Esto crea un comando de entrada "Launch".

> Una Activity sin publicar solo la pueden abrir tú y los miembros del equipo de la aplicación.

## 3. Vercel
1. *Add New → Project* → elige el repositorio.
2. Deja el *Root Directory* por defecto (la raíz). El framework debería detectarse como *Vite*.
3. En *Environment Variables* añade (Production):

| Nombre | Valor |
|---|---|
| `VITE_DISCORD_CLIENT_ID` | Client ID (público) |
| `DISCORD_CLIENT_ID` | el mismo Client ID |
| `DISCORD_CLIENT_SECRET` | Client Secret |
| `TURSO_DATABASE_URL` | la URL de tu base (`libsql://…`) |
| `TURSO_AUTH_TOKEN` | token de escritura |
| `TURSO_READ_TOKEN` | opcional: token de solo lectura (`turso db tokens create <db> --read-only`) |
| `UPSTASH_REDIS_REST_URL` | opcional: telemetria anonima (URL REST de la base de Upstash) |
| `UPSTASH_REDIS_REST_TOKEN` | opcional: token "Standard" (escritura) de esa base |

4. *Deploy*. Al terminar tendrás una dirección como `mi-proyecto.vercel.app`.

Cada vez que hagas `git push` a este repo, Vercel vuelve a desplegar solo. Si cambias una variable de entorno, hay que volver a desplegar.

## 3b. Cloudflare Pages (gratis, alternativa o respaldo a Vercel)
El mismo repositorio se despliega en Cloudflare Pages sin cambiar codigo: las funciones de `api/` se reutilizan desde `functions/` mediante `functions/_lib/adapter.js`, que traduce el formato de Vercel (`req`, `res`) al de Cloudflare. Los archivos estaticos son gratis e ilimitados; las funciones tienen 100.000 peticiones al dia, 10 ms de CPU por peticion y sin cargo por transferencia.

1. Cloudflare → *Workers & Pages → Create → Pages → Connect to Git* → elige el repositorio. *Framework preset*: Vite (`npm run build`, salida `dist`).
2. *Settings → Variables and Secrets*: las mismas de la tabla de Vercel (`DISCORD_CLIENT_SECRET`, `TURSO_*` y `UPSTASH_*` como *Secret*). `VITE_DISCORD_CLIENT_ID` es una variable normal que se lee al construir. Opcional: `DISCORD_BOT_TOKEN` (avatares en Profile), `NEWS_URL`.
3. *Settings → Runtime*: *Compatibility date* `2025-01-01` (o mas nueva) y *Compatibility flags* `nodejs_compat`, en Production y en Preview. Hay que volver a desplegar despues de cambiar variables o flags.
4. Prueba en `https://<proyecto>.pages.dev` antes de tocar Discord: `/api/manifest` debe devolver JSON (~24 KB) y `/api/news` las noticias.
5. En el portal de Discord cambia el Target del Prefix `/` a `<proyecto>.pages.dev` (sin `https://`). Para volver a Vercel basta con devolver el valor anterior.

**`public/manifest.json`**: en Vercel `/api/manifest` recortaba ~20 MB de manifiestos en el servidor. En Cloudflare Free no cabe en los 10 ms de CPU, asi que el recorte se hace antes y se sirve como archivo estatico. Hay que regenerarlo y hacer commit cuando cambien los manifiestos de `jakdf-backup-data` (igual que `calc.json`):
```
npm run build:manifest              # baja los manifiestos de GitHub
npm run build:manifest -- <carpeta> # o los lee de una carpeta local
```
Si el archivo falta, `/api/manifest` responde 502 y la Activity descarga los manifiestos completos como respaldo (mas lento).

**Cache:** las respuestas con `s-maxage` (`/api/news`, `/api/news-desk`, `/api/search`) se guardan con la Cache API de Cloudflare, como hacia el CDN de Vercel (sin `stale-while-revalidate`).

**Local:** crea `.dev.vars` con las variables y ejecuta `npm run cf:dev` (construye y arranca `wrangler pages dev`).

**Si Cloudflare te crea un Worker en vez de un Pages** (hoy el boton *Create* suele hacerlo): `wrangler.jsonc` ya esta en el repo. En *Settings → Build*: *Deploy command* `npm run deploy:worker` (construye la pagina, compila las funciones y despliega; el *Build command* puede quedar vacio o como `npm run build`). Este modo no lee la carpeta `functions/` por si solo: `build:worker` la compila en `dist-worker/index.js`, que es el `main` del Worker. Las variables sensibles (`DISCORD_CLIENT_SECRET`, `TURSO_*`, `UPSTASH_*`, `DISCORD_CLIENT_ID`) van como *Secret* para que un despliegue no las borre; `VITE_DISCORD_CLIENT_ID` va en *Build → Variables and secrets* porque se lee al construir. **No actives Zero Trust / Access en este Worker**: pide iniciar sesion y Discord no puede mostrar esa pantalla dentro de la Activity.

## 4. Conectar Discord con Vercel
En el portal: **Activities → URL Mappings** → añade
- Prefix: `/`
- Target: `mi-proyecto.vercel.app`  ← **sin** `https://`

## 5. Probar
Abre Discord, entra a un servidor donde esté tu bot (o a un chat privado), abre el **App Launcher** (botón + junto al chat o el icono de cohete) y elige tu aplicación. Debería cargar el inicio con SQUAD y PROFILE.

Prueba esto: PROFILE → *Edit my profile* → marca unos personajes → *Save*. Luego usa `/profile display` en el bot: tras unos minutos (el bot refresca su copia cada 15 min) debería mostrar lo mismo.

## Si algo falla
- **"No se pudo iniciar…"**: abre las herramientas de desarrollo de Discord de escritorio (Ctrl+Shift+I) y mira la consola y la pestaña Red.
- **Pantalla en blanco**: revisa que el Target del URL Mapping no tenga `https://` ni `/` al final.
- **"Discord rechazó el código"**: Client ID/Secret mal copiados en Vercel (¿redesplegaste después de cambiarlos?).
- **"La base de datos no responde"**: URL/token de Turso, o cuota agotada.
- **"Couldn't load the units list"**: faltan los URL Mappings `/gh` y `/cdn` (ver arriba) o el repositorio `jakdf-backup-data` no es público.
- **Noticias o logos del calendario sin imagen (recuadro vacio / icono roto)**: faltan los mappings `/tw` y `/kj8`, o la URL firmada de `asset.kj8-thegame.com` ya caduco (`Expires`); en ese caso hay que regenerar `last.json` / `date.json`.
- **Sin iconos de unidades**: revisa el mapping `/cdn` → `cdn.jsdelivr.net` (jsDelivr puede tardar unos minutos en ver un commit nuevo).

## Seguridad (lo importante)
- El navegador **nunca** ve el Client Secret ni los tokens de Turso: solo existen en las variables de Vercel.
- `/api/profile` averigua quién eres preguntándole a Discord con tu token; el ID del usuario nunca se acepta desde el navegador. Solo puedes escribir **tu** perfil; leer perfiles ajenos está permitido (son públicos).
- La web guarda con el botón *Save* (1 escritura). No guarda en cada clic.

---

## Personalizar el aspecto (sin tocar JavaScript)

Todo el estilo está en `src/styles/styles.css`.

- **Colores globales:** las variables de `:root` (arriba del archivo).
- **Colores del editor de squads:** el bloque `.squad { --g-panel: ...; --m-panel: ...; }` justo al inicio de la sección "editor de builds". `--g-*` es el panel de la grilla y `--m-*` el panel principal con las 3 pestañas.
- **Botones:** `.btn`, `.big.yellow / .green / .sky / .orange` (Share/Import) y `.mini`.
- **Fondos propios:** copia la imagen a `public/bg/` y úsala con `background: url("/bg/mi-fondo.webp") center/cover;`.
- **Por temporada:** en `main.js` pon `document.documentElement.dataset.season = "winter"` y en el CSS escribe `html[data-season="winter"] { --g-panel: #9fd8ff; }`.

Con `npm run dev` ves los cambios al instante.

## Noticias del inicio

La pantalla principal lee `news_list` de un JSON publicado en GitHub a traves de `/api/news` (la Activity no puede llamar
a dominios externos directamente). Por defecto usa
`https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main/last.json`; para cambiarlo define la
variable de entorno `NEWS_URL` en Vercel. Cada noticia necesita `text`, `http` (https), `icon` (URL https de la imagen; solo se aceptan `pbs.twimg.com` y `asset.kj8-thegame.com`; el base64 antiguo sigue funcionando)
y `expire` (segundos unix; `0` = no caduca). Las caducadas no se muestran. El resultado se cachea 5 minutos en el CDN de Vercel.

## Iconos

Los iconos estan incrustados como SVG en `src/ui/icons.js` (sin cargar Google Fonts, que Discord bloquea dentro de la Activity).
Para usar el glifo oficial de Material Symbols, copia el contenido del `.svg` y sustituyelo en la entrada correspondiente.

## Imagen de "SHARE SQUAD IMAGE"

Imita la del bot. Usa las fuentes y los iconos de personajes de `public/` y, opcionalmente, `public/icon/duo.png` y
`public/icon/and.png` (los separadores entre tarjetas; si faltan se dibujan `~` y `&`). Copialos desde `sys_save/profile/icon/` del bot.

## Pantalla de carga, fuentes y caché (v10)

- **Mensajes de carga**: edita `public/loading-tips.json` (`{"seconds": 10, "tips": [...]}`); cambian cada `seconds` segundos.
- **Imagen de carga**: `public/img/loading_banner.webp`. **Fuente del título**: `public/fonts/stalinist-one-regular.ttf`.
- **Caché de `/api/search`**: la respuesta lleva `Cache-Control` con `s-maxage` para que el CDN de Vercel la reutilice.
  Comprueba tras desplegar que funciona: `curl -sI -H "Authorization: Bearer x" "https://TU-APP/api/search?q=ali"` dos veces y mira
  `x-vercel-cache` (`MISS` la primera, `HIT` la segunda). Si siempre sale `MISS`/`BYPASS`, la cabecera `Authorization`
  impide cachear; la caché del navegador (120 s, mínimo 3 letras, 600 ms de espera) sigue reduciendo las lecturas.

## v0.2.0 (cambios)

- **Colores de prefijos**: `public/prefix_colors.json` (`damage_colors`: water, lightning, wind, ice, fire, pierce, blunt, slash).
  El color sale del PRIMER `element` de la unidad (o, si no tiene, su primer `damage_type`) en `manifest/manifest_character.json` (`comb_damg_elem` / `comb_damg_type`). La fuente es `sys_save/profile/prefix_colors.json`
  del bot (se crea sola con los valores por defecto); `npm run sync` lo copia aquí.
- **Pantalla de error**: `src/screens/error/error.js` (también se muestra ante cualquier promesa rechazada sin atrapar).
- **Reloj**: reinicio de actividad 04:00 JST, banner 12:00 JST, semanal los lunes 04:00 JST; tocar el cuadro alterna JST ↔ hora local.


## Verificación de la app en Discord: Terms of Service y Privacy Policy

Las dos páginas ya van incluidas en `public/` y Vercel las sirve en la raíz de tu dominio:

- `https://TU-DOMINIO.vercel.app/terms.html` → campo **Terms of Service URL**
- `https://TU-DOMINIO.vercel.app/privacy.html` → campo **Privacy Policy URL**

Se pegan en el Developer Portal → tu aplicación → **General Information**. Revisa que el texto coincida con lo que hace tu app (datos que guardas, contacto) antes de verificar.


## Esquema de la base y datos de cálculo (0.5.0)
- Tabla `profiles(user_id, username, data_unit, data_gear, data_save, calendar_join, calendar_edit)`. Si tu Turso tiene la tabla vieja (`data`, `updated_at`), ejecuta ANTES `python migrate_profiles.py --apply` desde el bot (con bot y Activity apagados); la Activity devuelve un error claro mientras siga el formato viejo.
- `public/calc.json` (stats de armas, personajes y Unipart) se genera con `python scripts/build_calc.py` a partir de `manifest_core.json` y `manifest_profile_rank.json` del repo de datos. Vuelve a generarlo cuando el juego añada datos y despliega.

## Avatares de otros jugadores (opcional, 0.5.1)
Añade en Vercel la variable `DISCORD_BOT_TOKEN` (el token del bot de Discord; solo lo usa `api/profile.js` para leer el avatar público de un usuario por su ID). Sin ella, los perfiles ajenos muestran el avatar por defecto. Tras cambiar los manifiestos del juego ejecuta `npm run build:calc` (regenera `public/calc.json` y recalcula los máximos).

## Telemetria anonima (opcional, 0.5.6)
Cuenta cuantas veces se abre cada herramienta (Squad Builder, Profile, Calendar y Articles) para saber cuales mejorar. Solo suma +1 a un contador por hora; no guarda quien lo abrio ni que articulo, build o perfil se vio.
1. Crea una base **Redis** gratuita en https://upstash.com (sin tarjeta) y copia, en su seccion REST, la URL y el token **Standard**.
2. En Vercel anade `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` y vuelve a desplegar. Sin ellas `/api/t` responde 204 y no cuenta nada.
3. Para verlo en tu PC: `UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_READONLY_TOKEN=... npm run telemetry` (usa el token **Read Only** de Upstash; acepta las horas como argumento: `npm run telemetry -- 48`).
4. Diagnostico: la respuesta de `POST /api/t` (con el token de Discord) trae la cabecera `X-Telemetry`: `sent`, `off` (faltan variables), `throttled`, `up-<codigo>` (Upstash rechazo la peticion) o `error`.
`/api/t` exige el mismo token de Discord que el resto de la API y solo acepta las 4 herramientas de `shared/telemetryEvents.js`.
