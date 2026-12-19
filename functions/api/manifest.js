// GET /api/manifest -> el estatico /manifest.json, sin leer ni recortar los manifiestos grandes.
// Redirect (y no un fetch al asset) para que la funcion no copie el cuerpo. El cliente nuevo ni siquiera llama aqui.
export function onRequestGet({ request }) {
  return Response.redirect(new URL("/manifest.json", request.url), 307);
}
