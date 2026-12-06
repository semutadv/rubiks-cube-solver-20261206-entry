// Coordinates and lookup tables for the two-phase search.
//
// Phase 1 coordinates (the whole cube group):
//   twist  0..2186   corner twists, base 3 over the first seven corners
//   flip   0..2047   edge flips, base 2 over the first eleven edges
//   slice  0..494    which four of the twelve edge positions hold the
//                    middle-layer edges FR FL BL BR (colex rank)
// Phase 2 coordinates (inside the subgroup H = <U, D, R2, F2, L2, B2>):
//   corn      0..40319  corner permutation, factorial rank
//   edge      0..40319  permutation of the eight U/D edges, factorial rank
//   slicePerm 0..23     permutation of the four slice edges in their places
//
// Move tables give the coordinate of a state after each of the 18 moves,
// built by applying the move to a representative cube of the coordinate.
// Pruning tables hold exact distances in a two-coordinate projection,
// filled by breadth-first search from the solved projection; a projection
// distance never exceeds the true distance, so the tables are admissible
// heuristics for IDA*.

import { CubieCube, MOVES } from './cube.mjs';

export const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495;
export const N_CORN = 40320, N_EDGE = 40320, N_SLICE_PERM = 24;
export const SLICE_SOLVED = 494; // slice edges exactly in positions 8..11

// The ten moves of the phase-2 subgroup, as move numbers.
export const H_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const BINOM = [];
for (let n = 0; n <= 12; n++) {
  BINOM.push([]);
  for (let k = 0; k <= 12; k++) {
    BINOM[n][k] = (k < 0 || k > n) ? 0 : (k === 0 || k === n) ? 1 : BINOM[n - 1][k - 1] + BINOM[n - 1][k];
  }
}

export function twistOf(cube) {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + cube.co[i];
  return t;
}

export function flipOf(cube) {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + cube.eo[i];
  return f;
}

export function sliceOf(cube) {
  // Positions of the slice edges (values 8..11), ranked in colex order.
  let rank = 0, seen = 0;
  for (let pos = 0; pos < 12; pos++) {
    if (cube.ep[pos] >= 8) {
      seen++;
      rank += BINOM[pos][seen];
    }
  }
  return rank;
}

function permRank(values) {
  const n = values.length;
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (values[j] < values[i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}

function permUnrank(rank, n) {
  const values = [];
  const pool = [];
  for (let i = 0; i < n; i++) pool.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const idx = (rank / f) | 0;
    rank -= idx * f;
    values.push(pool.splice(idx, 1)[0]);
  }
  return values;
}

export function cornOf(cube) {
  return permRank(cube.cp);
}

export function edgeOf(cube) {
  return permRank(cube.ep.slice(0, 8));
}

export function slicePermOf(cube) {
  return permRank([cube.ep[8] - 8, cube.ep[9] - 8, cube.ep[10] - 8, cube.ep[11] - 8]);
}

export function coordsOf(cube) {
  return {
    twist: twistOf(cube),
    flip: flipOf(cube),
    slice: sliceOf(cube),
    corn: cornOf(cube),
    edge: edgeOf(cube),
    slicePerm: slicePermOf(cube),
  };
}

// ---- representative cubes, one per coordinate value ----

function twistRep(t) {
  const cube = new CubieCube();
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    cube.co[i] = t % 3;
    sum += cube.co[i];
    t = (t / 3) | 0;
  }
  cube.co[7] = (3 - (sum % 3)) % 3;
  return cube;
}

function flipRep(f) {
  const cube = new CubieCube();
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    cube.eo[i] = f % 2;
    sum += cube.eo[i];
    f = (f / 2) | 0;
  }
  cube.eo[11] = sum % 2;
  return cube;
}

function slicePositions(rank) {
  // Inverse of the colex rank used by sliceOf: four ascending positions.
  const pos = [0, 0, 0, 0];
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (BINOM[p + 1][k] <= rank) p++;
    pos[k - 1] = p;
    rank -= BINOM[p][k];
  }
  return pos;
}

function sliceRep(s) {
  const cube = new CubieCube();
  const pos = slicePositions(s);
  const at = new Array(12).fill(-1);
  for (let k = 0; k < 4; k++) at[pos[k]] = 8 + k;
  let next = 0;
  for (let i = 0; i < 12; i++) if (at[i] < 0) at[i] = next++;
  cube.ep = at;
  return cube;
}

function cornRep(c) {
  const cube = new CubieCube();
  cube.cp = permUnrank(c, 8);
  return cube;
}

function edgeRep(e) {
  const cube = new CubieCube();
  const head = permUnrank(e, 8);
  for (let i = 0; i < 8; i++) cube.ep[i] = head[i];
  return cube;
}

function slicePermRep(p) {
  const cube = new CubieCube();
  const tail = permUnrank(p, 4);
  for (let i = 0; i < 4; i++) cube.ep[8 + i] = 8 + tail[i];
  return cube;
}

// ---- tables (filled by buildTables) ----

export const twistMove = new Uint16Array(N_TWIST * 18);
export const flipMove = new Uint16Array(N_FLIP * 18);
export const sliceMove = new Uint16Array(N_SLICE * 18);
export const cornMove = new Uint16Array(N_CORN * 18);
// Phase-2-only tables, indexed by H_MOVES position (0..9).
export const edgeMoveH = new Uint16Array(N_EDGE * 10);
export const slicePermMoveH = new Uint16Array(N_SLICE_PERM * 10);
export const cornMoveH = new Uint16Array(N_CORN * 10);

export const pruneTwistSlice = new Uint8Array(N_TWIST * N_SLICE);
export const pruneFlipSlice = new Uint8Array(N_FLIP * N_SLICE);
export const pruneTwistFlip = new Uint8Array(N_TWIST * N_FLIP);
export const pruneCornSlice = new Uint8Array(N_CORN * N_SLICE_PERM);
export const pruneEdgeSlice = new Uint8Array(N_EDGE * N_SLICE_PERM);

function fillMoveTable(table, count, rep, extract) {
  for (let v = 0; v < count; v++) {
    for (let m = 0; m < 18; m++) {
      const cube = rep(v);
      cube.applyMove(m);
      table[v * 18 + m] = extract(cube);
    }
  }
}

// Breadth-first fill of a two-coordinate distance table. moveA/moveB are
// move tables with the given row strides; moveIdx lists the column index
// to use for each step (the move number itself for full 18-move tables,
// the position in H_MOVES for the 10-move phase-2 tables).
function bfsPrune(table, sizeA, sizeB, moveA, strideA, moveB, strideB, moveIdx, startA, startB) {
  table.fill(255);
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0, tail = 0;
  const start = startA * sizeB + startB;
  table[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / sizeB) | 0;
    const b = cur - a * sizeB;
    const d = table[cur] + 1;
    for (let i = 0; i < moveIdx.length; i++) {
      const col = moveIdx[i];
      const na = moveA[a * strideA + col];
      const nb = moveB[b * strideB + col];
      const nidx = na * sizeB + nb;
      if (table[nidx] === 255) {
        table[nidx] = d;
        queue[tail++] = nidx;
      }
    }
  }
}

let built = false;
export function buildTables() {
  if (built) return;
  built = true;
  fillMoveTable(twistMove, N_TWIST, twistRep, twistOf);
  fillMoveTable(flipMove, N_FLIP, flipRep, flipOf);
  fillMoveTable(sliceMove, N_SLICE, sliceRep, sliceOf);
  fillMoveTable(cornMove, N_CORN, cornRep, cornOf);
  // Phase-2 tables over the ten subgroup moves.
  for (let e = 0; e < N_EDGE; e++) {
    for (let i = 0; i < 10; i++) {
      const cube = edgeRep(e);
      cube.applyMove(H_MOVES[i]);
      edgeMoveH[e * 10 + i] = edgeOf(cube);
    }
  }
  for (let p = 0; p < N_SLICE_PERM; p++) {
    for (let i = 0; i < 10; i++) {
      const cube = slicePermRep(p);
      cube.applyMove(H_MOVES[i]);
      slicePermMoveH[p * 10 + i] = slicePermOf(cube);
    }
  }
  for (let c = 0; c < N_CORN; c++) {
    for (let i = 0; i < 10; i++) cornMoveH[c * 10 + i] = cornMove[c * 18 + H_MOVES[i]];
  }
  const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const HIDX = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  bfsPrune(pruneTwistSlice, N_TWIST, N_SLICE, twistMove, 18, sliceMove, 18, ALL, 0, SLICE_SOLVED);
  bfsPrune(pruneFlipSlice, N_FLIP, N_SLICE, flipMove, 18, sliceMove, 18, ALL, 0, SLICE_SOLVED);
  bfsPrune(pruneTwistFlip, N_TWIST, N_FLIP, twistMove, 18, flipMove, 18, ALL, 0, 0);
  bfsPrune(pruneCornSlice, N_CORN, N_SLICE_PERM, cornMoveH, 10, slicePermMoveH, 10, HIDX, 0, 0);
  bfsPrune(pruneEdgeSlice, N_EDGE, N_SLICE_PERM, edgeMoveH, 10, slicePermMoveH, 10, HIDX, 0, 0);
}
