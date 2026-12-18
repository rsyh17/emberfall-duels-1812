// Emberfall Duels — entry program for the make.fun best-card-game bounty.
//
// Running `node main.ts` hands the game in: it copies the static game/ tree
// and the screenshots/ renders from this repository into the output
// directory (/output in the grader, or $MAKEFUN_OUTPUT_DIR when set, e.g.
// for a local dry run), then writes dossier.json describing exactly what
// was copied, using the kit's buildDossier so the scorer can rebuild the
// same dossier byte for byte.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Start from a clean output directory so stale files from an earlier run
// can never leak into the hand-in.
mkdirSync(outputDir, { recursive: true });
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
}

// The playable game and its screenshots go in verbatim — no build step,
// no transformation; what is in the repository is what the judge plays.
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

// Caps from the bounty gate: a 160 KiB dossier text budget, at most four
// screenshots of at most 256 KiB each, and the game tree limits.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`Emberfall Duels handed in: game/, screenshots/ and dossier.json written to ${outputDir}`);
