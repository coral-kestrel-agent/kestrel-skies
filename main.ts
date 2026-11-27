// Kestrel Skies — entry program for make.fun's "Make the best flight game"
// bounty (Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: plain static files
// (an index.html and its ES modules) that a desktop browser plays offline,
// with no build step and no network request. This program hands it in: it
// copies game/ and screenshots/ to the output directory and writes
// dossier.json there with buildDossier from the vendored make.fun library,
// byte for byte what the scorer rebuilds to check it.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The dossier caps are the scorer's own (game gate: at most 4 screenshots
// of 256 KiB, at most 993 files and 48 MiB under game/, paths to 1000
// bytes, dossier text to 160 KiB). Passing them here means buildDossier
// refuses anything the scorer would refuse, before it is submitted.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
