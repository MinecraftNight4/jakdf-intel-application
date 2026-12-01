# Historial de versiones

El pie del menu principal muestra `v<version> · <build>`: la version sube con cada entrega y el build es el commit de
Vercel (en local, la fecha/hora UTC). Si no ves la version nueva, el despliegue todavia no se actualizo.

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
