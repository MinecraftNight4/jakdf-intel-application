// Datos de presentacion del usuario de Discord (separado de discord.js para no cargar el SDK en las pruebas).
import { remote } from "./remote.js";

export const PFP_API = "https://avatar-cyan.vercel.app/api/pfp";
const isId = (id) => /^\d{5,25}$/.test(String(id));

/** Foto de perfil de la API de terceros (por ID de Discord). Dentro de Activity pasa por el URL Mapping ``/pfp``. */
export const pfpUrl = (id, inside) => (isId(id) ? remote(`${PFP_API}/${id}/image`, inside) : null);

/** Avatar por defecto de Discord (el de cuentas sin foto). */
export const defaultAvatarUrl = (id) => (isId(id) ? `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png` : null);

/** Fuentes de la foto en orden de preferencia: 1) la API de terceros, 2) el avatar de Discord por hash (el sistema de antes),
 *  3) opcionalmente el avatar por defecto. ``null`` = no hay ninguna (se muestra la inicial). */
export function avatarSources(id, hash = null, { withDefault = false, inside } = {}) {
  return [pfpUrl(id, inside), hash && isId(id) ? avatarUrl({ id, avatar: hash }) : null, withDefault ? defaultAvatarUrl(id) : null].filter(Boolean);
}
export function avatarUrl(user) {
  return user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : null;
}

export const displayName = (user) => user.global_name || user.username;
