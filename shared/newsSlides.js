// Noticias del carrusel.

/** Las noticias oficiales llevan el id del articulo (1004560) y enlazan a info.kj8-thegame.com/news/<id>; un tweet no. */
export function isArticleSlide(slide) {
  try { return /^\d{1,12}$/.test(String(slide?.id)) && new URL(slide.url).pathname === `/news/${slide.id}`; }
  catch { return false; }
}
