// Vigila last.json cada 30 minutos: si el bot marca o desmarca "game_offline" (juego en mantenimiento / caido) cambia el fondo
// y avisa con una notificacion. La primera lectura solo fija el estado de partida (sin aviso).
import { gameOfflineSince, transitionMessage } from "../../shared/gameOffline.js";
import { fetchLast } from "./remote.js";
import { setGameOffline } from "../ui/outage.js";
import { toast } from "../ui/ui.js";

export const LAST_WATCH_MS = 30 * 60 * 1000;

let since = null;                                    // null = aun sin lectura
export async function checkLast() {
  let next;
  try { next = gameOfflineSince(await fetchLast()); } catch { return; }      // sin red / GitHub caido: se reintenta en 30 min
  const message = since === null ? null : transitionMessage(since, next);
  since = next;
  setGameOffline(next);
  if (message) toast(message);
}

let timer = 0;
export function startLastWatch() {
  if (timer) return;
  checkLast();
  timer = setInterval(checkLast, LAST_WATCH_MS);
}
