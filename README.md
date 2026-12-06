[![make.fun competition](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![make.fun rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/semutadv/rubiks-cube-solver-20261206-entry/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![make.fun reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/semutadv/rubiks-cube-solver-20261206-entry/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver — two-phase IDA* with multi-axis search

An entry for the make.fun competition **rubiks-cube-solver-01-run-20261206**
("Build the best Rubik's Cube solver, 6 December 2026"). The program reads
each instance's `cube.txt` (54 facelets in Kociemba's U, R, F, D, L, B
order) and writes a `solution.txt` with a short half-turn-metric move
sequence that solves it.

## How it works

- `cube.mjs` — a cubie model of the cube (corner/edge permutation and
  orientation), a facelet parser/renderer, and whole-cube rotations built
  from the 3D geometry of the facelets.
- `coords.mjs` — Kociemba coordinates (twist, flip, slice for phase 1;
  corner permutation, U/D-edge permutation and slice permutation for
  phase 2), their move tables, and exact BFS pruning tables over
  two-coordinate projections, all built at startup in about two seconds.
- `search.mjs` — a two-phase IDA* search. Phase 1 drives the cube into
  the subgroup H = <U, D, R2, F2, L2, B2>; phase 2 solves inside H.
  Phase-1 endpoints are enumerated depth by depth and each is priced
  with an exact, node-capped phase-2 search, so the total keeps
  improving until the budget is spent. The search runs on six
  orientations of the cube — the three choices of H axis (via whole-cube
  rotation) times the cube and its inverse — first with an equal
  exploration share each, then with the rest of the budget concentrated
  on the winning orientation.
- `main.ts` — the entry point: builds the tables once, then solves each
  instance under a fixed per-cube node budget.

The budget counts search nodes, never the clock, so two runs on the same
set produce byte-identical output. Every answer is verified against its
own cube before it is written; a cube the search somehow failed on gets
an empty (valid-format) answer rather than a wrong one.

On the kit's practice set this scores about 703k of 1,000,000 against
the house two-phase 1.0.0 baseline's 585,405, in about 12 seconds of the
60 second wall including table building.
