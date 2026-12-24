// Wayfarer Vale — make.fun entry builder.
// Copies game/ and screenshots/ from beside this file into the output
// directory, then writes dossier.json built by the vendored kit helper.
// Node 22 standard library only; deterministic; no network.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

mkdirSync(outDir, { recursive: true });

for (const part of ["game", "screenshots"]) {
  const src = join(here, part);
  if (!existsSync(src)) {
    console.error("missing required directory: " + src);
    process.exit(1);
  }
  cpSync(src, join(outDir, part), { recursive: true, force: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(outDir, "dossier.json"), dossier);

// Report what was packaged, so a human can sanity-check the entry at a glance.
function treeBytes(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    total += statSync(path).isDirectory() ? treeBytes(path) : statSync(path).size;
  }
  return total;
}
const shots = readdirSync(join(outDir, "screenshots")).sort();
console.log("game/        " + treeBytes(join(outDir, "game")) + " bytes");
console.log("screenshots/ " + shots.join(", "));
const dossierBytes = typeof dossier === "string" ? Buffer.byteLength(dossier) : dossier.length;
console.log("dossier.json " + dossierBytes + " bytes");
console.log("Wayfarer Vale dossier written to " + join(outDir, "dossier.json"));
