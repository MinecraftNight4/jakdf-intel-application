// Aviso visual de "juego caido": mientras last.json traiga ``game_offline`` el fondo de la Activity es amarillo arriba
// (#fcd703) y se difumina a negro hacia abajo; al desaparecer el parametro vuelve el fondo normal.
// Los colores viven en styles.css (html[data-game-offline]); aqui solo se pone o quita la marca.

/** ``since`` = unix de la caida (``offline`` de /api/news-desk); 0 / vacio = servicio normal. */
export function setGameOffline(since, root = document.documentElement) {
  const down = Number(since) > 0;
  if (down) root.dataset.gameOffline = String(Math.floor(Number(since)));
  else delete root.dataset.gameOffline;
  return down;
}
