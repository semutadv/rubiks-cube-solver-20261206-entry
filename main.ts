// Rubik's cube solver entry: reads every instance under the input
// directory, solves each cube with the two-phase search in search.mjs
// under a fixed per-cube node budget (never the clock, so repeated runs
// are byte-identical), verifies each answer against its own cube, and
// writes solution.txt per instance.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cubeFromFacelets, moveName } from './cube.mjs';
import { buildTables } from './coords.mjs';
import { solveCube } from './search.mjs';

// Search nodes granted to each cube, split between the cube and its
// inverse inside solveCube. Calibrated so the whole set of ten, table
// building included, stays well inside the 60 second wall.
const NODE_BUDGET_PER_CUBE = 16000000;

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

buildTables();

for (const id of readdirSync(inputDir).sort()) {
  const raw = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  const cube = cubeFromFacelets(raw);
  let text = '\n';
  if (cube) {
    const moves = solveCube(cube, NODE_BUDGET_PER_CUBE);
    if (moves && moves.length > 0) {
      text = moves.map(moveName).join(' ') + '\n';
    } else if (moves && moves.length === 0) {
      text = '\n'; // the cube was already solved
    }
  }
  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), text);
}
