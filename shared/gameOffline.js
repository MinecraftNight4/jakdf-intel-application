// "game_offline" de last.json: unix (segundos) de cuando el bot detecto que el juego estaba caido (503 en las noticias o
// tienda en mantenimiento). Si no existe, el servicio esta bien. Se usa en api/news-desk.js y api/news.js.

/** Segundos unix de la caida, o 0 si no hay caida. Solo acepta numeros positivos (tambien milisegundos, por si acaso). */
export function gameOfflineSince(last) {
  const n = Number(last?.game_offline);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

/** Con el juego caido solo vale la noticia ``tweet_latest``. ``entries`` = [[clave, item], ...] de ``news_list``.
 *  Si ``news_list`` es una lista (sin claves) no se puede saber cual es el tweet: no queda nada. */
export function whenOffline(entries, offline) {
  return offline ? entries.filter(([key]) => key === "tweet_latest") : entries;
}
