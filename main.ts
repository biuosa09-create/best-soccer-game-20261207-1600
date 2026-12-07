// Harbour City Strikers — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside it into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json with
// buildDossier from vendor/makefun-game.ts, the summary the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Mount-point safety: the grader's /output is a mount point, so this program
// never removes the output directory itself. It creates it, then removes only
// the three entries it owns inside it (game/, screenshots/, dossier.json)
// before writing them fresh — a second run into the same directory therefore
// writes byte-identical output.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for this bounty (kit.json): 4 screenshots at most 256 KiB
// each, game/ at most 993 files and 48 MiB, the dossier text at most 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Remove one of the entries this program owns inside the output directory. */
function clearOwned(name: string): void {
  const target = join(outDir, name);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
}

/** A short, human-readable report of why buildDossier refused this entry. */
function refusalLines(): string[] {
  const lines: string[] = [];
  const gameDir = join(outDir, 'game');
  const shotsDir = join(outDir, 'screenshots');
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const st = statSync(path);
      entries += 1;
      if (st.isDirectory()) walk(path);
      else bytes += st.size;
    }
  };
  try {
    walk(gameDir);
  } catch {
    lines.push('dossier: game/ is missing or cannot be read');
  }
  if (entries > 993) lines.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
  if (bytes > 50331648) lines.push(`dossier cap: game/ comes to ${bytes} bytes (max 50331648)`);
  try {
    const indexBytes = statSync(join(gameDir, 'index.html')).size;
    if (indexBytes > 1048576) lines.push(`dossier cap: game/index.html is ${indexBytes} bytes (max 1048576)`);
  } catch {
    lines.push('dossier: game/index.html is missing');
  }
  try {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) lines.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > 262144) lines.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  } catch {
    lines.push('dossier: screenshots/ is missing or cannot be read');
  }
  return lines;
}

mkdirSync(outDir, { recursive: true });
clearOwned('game');
clearOwned('screenshots');
clearOwned('dossier.json');
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = refusalLines();
  console.error(
    [
      `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
      ...found.map((line) => `  ${line}`),
      `(buildDossier stopped at the first it met: ${err.message})`,
    ].join('\n'),
  );
  process.exitCode = 1;
}
