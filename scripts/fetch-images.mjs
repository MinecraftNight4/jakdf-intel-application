// Copia los iconos de jakdf-backup-data a public/units/ para que viajen dentro del build y los sirva la propia app.
// Sin esto cada icono se pide a jsDelivr a traves del proxy de Discord (IPs compartidas) y acaba en error 429.
//
// Uso:
//   npm run fetch:images                 # clona (solo assets/) desde GitHub
//   npm run fetch:images -- <carpeta>    # o copia de un clon local de jakdf-backup-data
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = process.env.IMAGES_REPO_URL || "https://github.com/MinecraftNight4/jakdf-backup-data";
const OUT = fileURLToPath(new URL("../public/units", import.meta.url));
const KINDS = ["characters", "weapons", "uniparts"];

let source = process.argv[2];
let temp = null;
try {
  if (!source) {
    temp = await mkdtemp(join(tmpdir(), "jakdf-images-"));
    const git = (...args) => execFileSync("git", args, { stdio: "inherit" });
    git("clone", "--depth", "1", "--filter=blob:none", "--sparse", REPO, temp);
    git("-C", temp, "sparse-checkout", "set", ...KINDS.map((kind) => `assets/${kind}`));
    source = temp;
  }
  await rm(OUT, { recursive: true, force: true });
  for (const kind of KINDS) {
    await cp(join(source, "assets", kind), join(OUT, kind), { recursive: true });
    const count = (await readdir(join(OUT, kind))).length;
    if (!count) throw new Error(`assets/${kind} esta vacio`);
    console.log(`public/units/${kind}: ${count} imagenes`);
  }
} finally {
  if (temp) await rm(temp, { recursive: true, force: true });
}
