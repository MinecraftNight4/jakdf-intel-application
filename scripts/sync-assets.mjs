// Copia lo que necesita la web desde el repositorio del bot: colores de prefijos y fuentes.
//     npm run sync -- ../intel-jakdf-service      (ruta al repo del bot; tambien vale la variable BOT_DIR)
// Despues haz commit de lo que cambie en public/.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const botDir = resolve(process.argv[2] || process.env.BOT_DIR || join(here, "..", "..", "intel-jakdf-service"));
const bot = join(botDir, "sys_save", "profile");
const out = join(here, "..", "public");
if (!existsSync(bot)) {
  console.error(`No encuentro ${bot}\nIndica la carpeta del repo del bot:  npm run sync -- ../mi-bot`);
  process.exit(1);
}

// Colores de los prefijos (tipo de daño -> color): el archivo del bot es la fuente; si no existe se queda el de public/.
const colorsFile = join(bot, "prefix_colors.json");
if (existsSync(colorsFile)) { copyFileSync(colorsFile, join(out, "prefix_colors.json")); console.log("prefix_colors.json copiado"); }

// (La lista de unidades y sus iconos ya no se copian: la Activity los lee del repositorio jakdf-backup-data.)
const copyAll = (from, to, ext) => {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) if (name.toLowerCase().endsWith(ext)) { copyFileSync(join(from, name), join(to, name)); n++; }
  return n;
};
console.log(`fuentes: ${copyAll(bot, join(out, "fonts"), ".ttf")}`);
