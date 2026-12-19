# Historial de versiones

El pie del menu principal muestra `v<version> · <build>`: la version sube con cada entrega y el build es el commit de
Vercel (en local, la fecha/hora UTC). Si no ves la version nueva, el despliegue todavia no se actualizo.

## 0.5.12
- El catalogo (`/manifest.json`) y `calc.json` se leen como archivos estaticos y se guardan en IndexedDB por build. `/api/manifest` solo redirige: ya no descarga ni recorta los manifiestos de ~20 MB.
- News Desk, el calendario y el aviso de juego caido leen `jakdf-backup-data` en el cliente (mappings `/gh` y `/tv`). El Worker ya no publica `/api/news` ni `/api/news-desk`. Las imagenes no pasan por `/api/media`.
- Preferencias locales (pestañas, filtros, modo del escritorio). El perfil compartido con el bot sigue en Turso. La copia local del perfil propio dura 2 minutos y no sustituye al guardado remoto.
- `wrangler.jsonc` ya no incluye `TURSO_DATABASE_URL` ni `UPSTASH_REDIS_REST_URL`. Esas variables van como Secret. Si la URL de Upstash del repositorio publico tenia contraseña, hay que rotarla.

## 0.5.11
- **Hosting en Cloudflare Pages** (Vercel sigue funcionando como respaldo): `functions/` contiene las funciones de `api/` adaptadas con `functions/_lib/adapter.js` (mismo codigo, sin duplicar). Las respuestas con `s-maxage` se guardan en el cache de Cloudflare igual que en el CDN de Vercel.
- `/api/manifest` en Cloudflare sirve el archivo estatico `public/manifest.json` (`npm run build:manifest`), porque recortar ~20 MB de JSON no cabe en los 10 ms de CPU del plan gratuito.
- Las imagenes y videos de las noticias ya no pasan por una funcion (`/api/media`): van directo por los URL Mappings de Discord (nuevo `/tv` -> `video.twimg.com`). Esa funcion fue la que agoto el limite de Fast Origin Transfer de Vercel.
- `api/share.js` usa `Uint8Array` en lugar de `Buffer`.

## 0.5.10
- Noticias: el recuadro "Loading news…" ya no aparece a la izquierda para luego saltar al centro; tiene el mismo tamaño y posición que el escritorio de noticias.

## 0.5.9
- **Fotos de perfil** vía API de terceros (`avatar-cyan.vercel.app/api/pfp/<id>/image`). Requiere el URL Mapping `/pfp` → `avatar-cyan.vercel.app`. Orden de respaldo: API → avatar de Discord (hash) → avatar por defecto (Profile) → inicial del nombre.
- Botones FULL ROSTER / MY ROSTER / SEARCH: al seleccionarse solo se oscurece la barra de color (ya no se aclara el relleno) y se quitó la barra gris que quedaba entre ellos.

## 0.5.8
- **Squad Builder**: nuevo diseño igual al de Profile (ancho completo, paneles grises), botón "Reset n/N", lista de 4 personajes por fila, botones FULL ROSTER / MY ROSTER / SEARCH en #05d6ed, cuadros de personaje #515256 (también en el Roster de Profile) y SHARE / IMPORT ya no se estira (los botones pasan de fila si no caben).
- **Modo vista previa** (PREVIEW MODE / EDIT MODE): muestra la imagen de la build; se abre al importar un squadcode o al entrar por un enlace de build.
- "Copy /squad command" copia `/squad squadcode:<código> private:`.
- Los artículos del menú principal van ordenados por fecha de lanzamiento (el más nuevo primero).
- Al editar un personaje, el material de los Uniparts se lista por orden alfabético.
- Profile muestra el título "PROFILE" arriba.
- Tocar una noticia oficial del carrusel abre su ventana (los tweets siguen abriendo el enlace).
- **Notificaciones**: arriba al centro, fondo negro al 90% con difuminado a los lados, máximo 3 (sale la más vieja), duran 8 s con desvanecido rápido y se quitan al tocarlas.
- Cada 30 minutos se lee `last.json`: si `game_offline` aparece o desaparece se actualiza el fondo y se avisa.

## 0.5.7
- **Aviso de juego caido**: cuando `last.json` trae `game_offline` (el bot detecto un 503 en las noticias o la tienda en mantenimiento) el fondo de la App pasa a amarillo (`#fcd703`) arriba y se difumina a negro hacia abajo; el titulo se oscurece para leerse. Al desaparecer el parametro vuelve el fondo normal (se comprueba cada vez que se abre el menu principal).
- Mientras `game_offline` exista, el carrusel de noticias solo muestra `tweet_latest`. `/api/news-desk` devuelve ademas `offline` (unix de la caida, 0 si no hay) y `/api/news` aplica la misma regla.

## 0.5.6
- **Telemetria anonima de uso**: cuenta cuantas veces se abre cada herramienta (Squad Builder, Profile, Calendar y Articles) por hora, para saber cuales mejorar. Solo suma +1 a un contador: no guarda quien lo abrio ni que articulo, build o perfil se vio. `/api/t` exige el token de Discord y los contadores viven en Upstash Redis. Se consulta con `npm run telemetry`.
- Variables nuevas de Vercel, opcionales (sin ellas no se cuenta nada): `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.
- Politica de privacidad actualizada: describe los contadores y anade a Upstash como proveedor.

## 0.5.5
- **Noticias y calendario con imagen por URL**: `last.json` / `date.json` ya no traen base64 sino la URL en `icon` y `article_logo`. `/api/news` solo acepta https de `pbs.twimg.com` y `asset.kj8-thegame.com` (el base64 antiguo sigue valiendo) y el calendario acepta URL o base64.
- **URL Mappings nuevos (Developer Portal)**: `/tw` -> `pbs.twimg.com` y `/kj8` -> `asset.kj8-thegame.com`. Sin ellos las imagenes no cargan dentro de Discord.
- Si una URL firmada ya caduco, la tarjeta muestra el recuadro vacio (y el logo del calendario el icono roto, sin zoom) en vez de una imagen rota.

## 0.5.2
- Eliminados los relojes y contadores de zona horaria de la pantalla principal.
- Los lectores aceptan manifiestos V2 indexados por ID y `manifest_uniparts.json` con `unipart_material` / `unipart_data`, manteniendo compatibilidad con los nombres anteriores.
- Las reglas `base_disable_weapon`, `base_disable_unipart` y `potential_enable_unipart` se aplican al editor y al motor; el potencial de desbloqueo prevalece sobre la restricción base de uniparts.
- Los máximos de estadísticas respetan las restricciones de equipamiento.

## 0.5.1 (hotfix)
- **Reveal build** y editor de builds: datos del arma (`·Ascension ·Amplify/100 ·Level/100` y `❤️HP +n 💥ATK +n 🛡️DEF +n`).
- **Fórmula**: el stat fijo de las uniparts se suma a la base ANTES de aplicar el porcentaje. `public/calc.json` regenerado con los máximos recalculados por el motor de la app (`node scripts/recompute_max.mjs`, o `npm run build:calc`).
- Listas desplegables con barra de desplazamiento azul (antes la del sistema).
- **Foto de perfil de otros jugadores**: la API pide el avatar a Discord con `DISCORD_BOT_TOKEN` (variable opcional de Vercel); sin ella se ve el avatar por defecto, o la inicial si el CDN no carga.
- **PROFILE**: tarjeta de cuenta horizontal (avatar a la izquierda, datos a la derecha) que ocupa mucho menos alto.
- **Menús**: pestañas y paneles con el nuevo estilo (pestaña elegida #6b6b6b, borde #454545, no elegidas #1e1f22); la caja de objetos usa fondo #252527 y borde #000.
- **EDIT PROFILE – Characters**: sliders Ascension (0-6), Potential (0-5) y Level (0-100); sin reclamar se ven los 3 sliders (apagados) y debajo "Claim character"; reclamado se activan (Potential solo si el personaje lo admite). Todas las filas miden lo mismo. El Level se guarda ahora en `data_unit` (los datos antiguos siguen siendo válidos: sin nivel = nivel 1).
- **EDIT PROFILE – Weapons**: sliders Ascension (0-4), Amplify (0-100) y Level (0-100) con el mismo comportamiento.
- **Build character**: muestra los datos del arma elegida (Ascension, Level, Amplify y sus stats), cada pieza tiene dos dropdowns (Stat Type y Value) y todos los dropdowns son propios de la app, no los del sistema.
- **Tooltips** de Characters y Weapons con el formato nuevo (Ascension/Potential/Level y stats; armas con Ascension/Amplify/Level y stats).
- **Rangos**: la base del personaje ya no cuenta; reclamar deja la barra vacía y se llena con nivel, dupes, potencial, arma y uniparts.
- **Filtros** como botones tipo STYLE: personajes (Element, Tier, Weapon type) y armas (Weapon type, Tier), en VIEW y en EDIT.
- El bot conserva el Level de la Activity al editar dupes.

## 0.5.0
- **PROFILE rehecho**: pestañas Roster / Characters / Weapons. Roster: cada unidad con su barra de rango C/B/A/S (media de HP, ATK, DEF y SPD de su build frente al máximo de `manifest_profile_rank.json`; C <40 %, B 40–70 %, A 70–90 %, S ≥90 %, con el mejor de sus 3 grupos de Unipart) y "Reveal build". Characters y Weapons: cuadrículas con lo no obtenido en gris y tooltips (título con el color del elemento, nombre, Dupes / Potential, Ascension / Amplified).
- **EDIT PROFILE**: "Claim character/weapon", ✕ para quitar, sliders con el número dentro (mantén 3 s para ir más despacio): armas Level 0-100, Ascension 0-4, Amplify 0-100; personajes Ascension 0-6 (= dupes) y Potential 0-5 si lo tiene. "Build character": arma (solo las tuyas y compatibles) y 3 grupos de Unipart (material + Arms/Chest/Legs con estrellas, atributo y número), con panel de stats por grupo y diferencia entre grupos.
- Tarjeta de perfil: NAME @usuario, UUID, personajes y armas obtenidos/disponibles, "Open profile" (`discord.com/users/{id}`) y "Share profile" (enlace de la Activity con `referrer_id`). Abrir tu propio `referrer_id` ya no abre tu perfil como si fuera ajeno.
- Fuente **Roboto Mono** (texto más grande) en TODO: pantallas, diálogos, errores e imagen de build compartida. Solo JAKDF INTEL y las letras de rango (S/A/B/C) usan Stalinist One. Pantalla de carga en CALENDAR.
- **Base de datos**: `profiles(user_id, username, data_unit, data_gear, data_save, calendar_join, calendar_edit)`. La tabla vieja (`data`, `updated_at`) se migra UNA vez con `migrate_profiles.py` del bot; ni el bot ni la Activity convierten nada y avisan si encuentran el formato viejo.
- Cálculo de stats en el navegador con `public/calc.json` (se regenera con `python scripts/build_calc.py` cuando cambien los manifiestos del juego).

## 0.5.0
- **Nuevos datos del juego**: la lista de personajes se lee de `manifest/manifest_character.json` (UUID de 8 dígitos) y los iconos de `asset/character/{uuid}.png`. También se leen `manifest_weapon.json` y `manifest_unipart.json` (`asset/weapon|unipart/`), de momento sin pantalla propia.
- Los **perfiles** pasan a un formato nuevo (versión 2) que admite UUID grandes y los **códigos de squad** a la versión 3 (UUID de 4 bytes; son más largos). Los formatos antiguos ya no se leen: los datos guardados se pasan antes con `migrate_profiles.py` (en el bot).

## 0.4.2
- Imagen ampliada: el botón de cerrar (✕ rojo) pasa a la barra de zoom (antes arriba a la izquierda no era pulsable en móvil). Tocar una zona libre cierra la imagen aunque se haya arrastrado o hecho zoom antes.
- Squad Builder: nueva pestaña **X8 UNITS** (cuadrícula de 4×2). Al cambiar entre X4/X8/X16 se conservan las unidades ya elegidas.
- Los códigos de squad de 8 casillas usan la versión de cabecera 2 (el bot `/squad` y la Activity actualizados los leen y escriben; versiones anteriores no).

## 0.4.1
- La imagen ampliada tiene zoom: rueda del ratón, pellizco, doble clic/toque, botones − / + / 1:1 y arrastre para moverla (también teclas + − 0).
- PROFILE: nuevo botón DELETE (al lado de EDIT UNITS) con ventana de confirmación y CAPTCHA de 8 caracteres; borra tu perfil de la base de datos (`DELETE /api/profile`).
- Páginas públicas `privacy.html` (Política de Privacidad) y `terms.html` (Términos de Servicio) para la verificación de la app en Discord.
- "Clear cache" ya no recarga la página (dejaba la Activity cargando para siempre): vacía la caché, vuelve a pedir los datos y regresa al menú.
- Barras de desplazamiento más gruesas y con el diseño de la del Squad Builder (pista oscura con borde y barra cian centrada con marco negro).
- Gachas: nueva entrada "Featured characters" y personajes/armas listados uno por línea ("- texto").
- Los pop-ups nunca superan el alto de la pantalla: el contenido se desplaza por dentro y los botones quedan dentro del cuadro.
- Barras de desplazamiento del calendario y de los pop-ups con el nuevo diseño (pista negra, barra fina cian).
- Las imágenes de los pop-ups se amplían al pulsarlas (se cierran tocando fuera o con la X roja).
- Selector de semanas: al abrir queda centrada la semana actual; izquierda/derecha van a la semana anterior/siguiente y, si es el tope, quedan seleccionadas.

## 0.4.0
- CALENDAR rediseñado: filtros Events / Gachas / Upcoming (verde `#00ff40` activo, `#2c4532` apagado), selector de 3 semanas (semana del año, se mueve con el scroll, límites: 1 semana antes de la actual y 1 después de lo último listado) y botón Refresh (máx. 1 por minuto).
- Pop-ups con logo (o icono de imagen rota si no hay), fechas largas ("Friday, December 4 2026 00:00") con temporizador y el formato nuevo para Gachas y Eventos.
- Gachas con dos finales: la parte que se desvanece (después de `banner_end` / `event_end`) va más transparente con un separador.
- Upcoming: marcas del roadmap (`last.json → calendar.future`) como círculos; desaparecen al cumplirse la fecha.
- Corregido el pequeño desfase entre la regla de días y las líneas de la cuadrícula.
- Botón "Clear cache" en la ventana de créditos; el botón de versión ahora es de estilo "square".

## 0.3.0
- Nueva pantalla **CALENDAR** (estilo ZZZ): 6 semanas con días, barras de color por evento/gacha, línea roja con la fecha y hora actuales y filtros SHOW ALL / GACHAS / EVENTS. Fechas en tu zona horaria.
- La versión del menú principal es ahora un botón cuadrado: abre los créditos y el changelog (texto arrastrable).
- Unidades e iconos se leen de `jakdf-backup-data` (ya no se guardan en `public/`). Requiere los URL Mappings `/gh` y `/cdn` (ver SETUP.md).
- Con `referrer_id` en el enlace (comando `/profile` del bot) la Activity abre directamente PROFILE (el del jugador indicado).

## 0.2.5
- Botón atrás e IMPORT vuelven al estilo "style" (esquina inferior derecha recortada).
- Todos los cuadros de texto: borde gris y azul al seleccionarlos.

## 0.2.4
- Concepto B (cuadrado) también en: botones de compartir/copiar/importar del Squad Builder, la lista de herramientas del menú principal (SQUAD BUILDER / PROFILE) y el botón atrás.

## 0.2.3
- Botones nuevos en toda la Activity. Concepto A (Squad Builder, diálogos, botón atrás): fondo `#363b3b`, borde `#1d1d1d`, barra de color a la izquierda y corte diagonal abajo-derecha. Concepto B (Profile): fondo `#373a3c` con esquinas de color; variantes solo-icono, vertical 1:1 y horizontal.
- El color de la barra/esquinas se cambia con la variable CSS `--c` (p. ej. SAVE CHANGES parpadea en verde, estrellas activas en dorado).

## 0.2.2
- Cuadros de diálogo con marco estilo juego (esquinas cortadas, borde blanco, interior oscuro, marcas en los bordes, botones con barras laterales).
- Búsqueda de perfiles (PROFILE y SQUAD BUILDER): ya no busca mientras escribes; solo al pulsar el botón de buscar (icono `person_search`) o Enter. En el Squad Builder la pestaña SEARCH abre el mismo diálogo.

## 0.2.1
- Ventana minimizada: tambien se detecta por tamaño (≤480×240), no solo por el evento de Discord. Muestra solo el título.
- La versión ahora lleva el build (commit) para comprobar el despliegue.

## 0.2.0
- Pantalla de error (autorización, perfiles, errores sin atrapar) y modo minimizado.
- Reloj: reinicios en JST/hora local, color de prefijos por `element`/`damage_type`, editor con "SAVE CHANGES" parpadeante.

## 0.1.0
- Perfiles, Squad Builder, noticias, pantalla de carga.
