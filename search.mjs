// Two-phase search with iterative deepening and a fixed work budget.
//
// Phase 1 drives the cube into the subgroup H = <U, D, R2, F2, L2, B2>
// (all edges oriented, all corners oriented, slice edges in the middle
// layer). Phase 2 solves inside H. Neither phase settles for its first
// answer: phase 1 enumerates its solutions depth by depth and each one is
// priced with an exact phase-2 search bounded by the best total so far,
// so the total keeps dropping until the node budget runs out. The same
// search also runs on the inverse cube and the better of the two wins.
// The budget counts search nodes only, never the clock, so two runs of
// the program on the same cube always produce the same answer.

import { CubieCube, invertSequence, cubeToFacelets, cubeFromFacelets, rotateFacelets, ROTATIONS } from './cube.mjs';
import {
  N_SLICE, SLICE_SOLVED, H_MOVES,
  twistMove, flipMove, sliceMove,
  cornMoveH, edgeMoveH, slicePermMoveH,
  pruneTwistSlice, pruneFlipSlice, pruneTwistFlip, pruneCornSlice, pruneEdgeSlice,
  coordsOf, buildTables,
} from './coords.mjs';

// H_MOVES faces, in H_MOVES order: U R F D L B -> 0 1 2 3 4 5.
const H_FACE = [0, 0, 0, 1, 2, 3, 3, 3, 4, 5];
// Phase-2 moves allowed after a move of the given face (index face + 1;
// index 0 is "no previous move"). Same face is out; after D, U is out
// too, because U and D commute and U-first is the canonical order.
const NEXT2 = [];
for (let prev = -1; prev < 6; prev++) {
  const list = [];
  for (let i = 0; i < 10; i++) {
    const f = H_FACE[i];
    if (f === prev) continue;
    if (prev === 3 && f === 0) continue;
    list.push(i);
  }
  NEXT2.push(list);
}

const path1 = new Int8Array(32); // current phase-1 path (move numbers)
const path2 = new Int8Array(32); // current phase-2 path (move numbers)
const H_SET = new Set(H_MOVES);

export class Searcher {
  constructor() {
    this.nodes = 0;
    this.nodeLimit = 0;
    this.aborted = false;
    // Per-call node cap for phase 2: a single hard phase-1 endpoint must
    // not eat the whole budget, so a phase-2 call can give up on its own
    // (callAborted) without killing the whole search (aborted).
    this.callCap = Infinity;
    this.callAborted = false;
  }

  // ---- phase 2: exact IDA* inside H ----

  dfs2(corn, edge, sp, depth, bound, prevFace) {
    if (this.aborted || this.callAborted) return false;
    this.nodes++;
    if (this.nodes >= this.nodeLimit) { this.aborted = true; return false; }
    if (this.nodes >= this.callCap) { this.callAborted = true; return false; }
    const h = Math.max(pruneCornSlice[corn * 24 + sp], pruneEdgeSlice[edge * 24 + sp]);
    if (depth + h > bound) return false;
    if (h === 0) return true;
    const nexts = NEXT2[prevFace + 1];
    for (let k = 0; k < nexts.length; k++) {
      const hi = nexts[k];
      path2[depth] = H_MOVES[hi];
      if (this.dfs2(
        cornMoveH[corn * 10 + hi],
        edgeMoveH[edge * 10 + hi],
        slicePermMoveH[sp * 10 + hi],
        depth + 1, bound, H_FACE[hi],
      )) return true;
    }
    return false;
  }

  // Exact phase-2 length when it is at most maxLen, else Infinity (also
  // when the per-call node cap runs out first). On success the moves
  // are left in path2 and the length returned.
  phase2(corn, edge, sp, maxLen, nodeCap = Infinity) {
    let h = Math.max(pruneCornSlice[corn * 24 + sp], pruneEdgeSlice[edge * 24 + sp]);
    this.callCap = this.nodes + nodeCap;
    this.callAborted = false;
    let result = Infinity;
    for (let bound = h; bound <= maxLen; bound++) {
      if (this.dfs2(corn, edge, sp, 0, bound, -1)) { result = bound; break; }
      if (this.aborted || this.callAborted) break;
    }
    this.callCap = Infinity;
    this.callAborted = false;
    return result;
  }

  phase2LowerBound(corn, edge, sp) {
    return Math.max(pruneCornSlice[corn * 24 + sp], pruneEdgeSlice[edge * 24 + sp]);
  }

  // ---- phase 1: IDA* enumeration toward H ----

  // Depth-first walk of phase-1 paths of length exactly `bound` (in
  // enumerate mode) or the first one found (in first mode). onGoal(depth)
  // is called at every H state reached at the target depth; returning
  // true stops the walk.
  dfs1(twist, flip, slice, depth, bound, prevFace, firstOnly, onGoal) {
    if (this.aborted) return true;
    this.nodes++;
    if (this.nodes >= this.nodeLimit) { this.aborted = true; return true; }
    const h = Math.max(
      pruneTwistSlice[twist * N_SLICE + slice],
      pruneFlipSlice[flip * N_SLICE + slice],
      pruneTwistFlip[twist * 2048 + flip],
    );
    if (depth + h > bound) return false;
    if (h === 0) {
      // In H. A phase-1 path that ends with a phase-2 move is the same
      // decomposition as its prefix plus that move inside phase 2, and
      // the prefix is enumerated at the shallower depth, so skip it.
      if (depth > 0 && H_SET.has(path1[depth - 1])) return false;
      // In enumerate mode only exact-depth goals count; shorter
      // ones belonged to an earlier, shallower pass.
      if (firstOnly || depth === bound) return onGoal(depth);
      return false;
    }
    if (depth === bound) return false;
    const prevAxis = prevFace % 3;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (face % 3 === prevAxis && face < prevFace) continue;
      path1[depth] = m;
      const stop = this.dfs1(
        twistMove[twist * 18 + m],
        flipMove[flip * 18 + m],
        sliceMove[slice * 18 + m],
        depth + 1, bound, face, firstOnly, onGoal,
      );
      if (stop) return true;
    }
    return false;
  }

  // Solve one cubie cube (not its inverse) within the node budget.
  // Returns the move list, or null when the budget ran out before any
  // solution was verified.
  solveOne(cube, nodeLimit) {
    this.nodes = 0;
    this.nodeLimit = nodeLimit;
    this.aborted = false;
    const start = coordsOf(cube);
    let best = Infinity;
    let bestMoves = null;
    let stopOnFind = true;

    // Price the phase-1 endpoint that path1[0..depth-1] reaches, with
    // phase 2 capped at `cap` nodes so one hard endpoint cannot eat the
    // whole budget. Returns true when the walk should stop.
    const consider = (depth, cap) => {
      const mid = cube.clone();
      for (let i = 0; i < depth; i++) mid.applyMove(path1[i]);
      const mc = coordsOf(mid);
      const room = best === Infinity ? 24 : best - depth - 1;
      if (room < 0) return false;
      if (depth + this.phase2LowerBound(mc.corn, mc.edge, mc.slicePerm) >= best) return false;
      const len2 = this.phase2(mc.corn, mc.edge, mc.slicePerm, room, cap);
      if (len2 !== Infinity && depth + len2 < best) {
        best = depth + len2;
        bestMoves = [];
        for (let i = 0; i < depth; i++) bestMoves.push(path1[i]);
        for (let i = 0; i < len2; i++) bestMoves.push(path2[i]);
        if (best <= this.lowerBound) return true; // cannot do better
        if (stopOnFind) return true;
      }
      return this.aborted;
    };

    const h1 = Math.max(
      pruneTwistSlice[start.twist * N_SLICE + start.slice],
      pruneFlipSlice[start.flip * N_SLICE + start.slice],
      pruneTwistFlip[start.twist * 2048 + start.flip],
    );
    // No total can beat the phase-1 distance itself, so h1 bounds the
    // search from below: reaching it ends the improvement pass early.
    this.lowerBound = h1;

    // Quick pass: enumerate phase-1 endpoints depth by depth from the
    // lower bound up; the first endpoint whose phase 2 prices inside
    // its node cap is a complete (plain two-phase) solution.
    let firstDepth = -1;
    for (let d1 = h1; d1 <= 24 && best === Infinity && !this.aborted; d1++) {
      this.dfs1(start.twist, start.flip, start.slice, 0, d1, -1, false, (depth) => consider(depth, 200000));
      if (best !== Infinity) firstDepth = d1;
    }
    if (best === Infinity) return bestMoves; // budget died in the quick pass

    // Improvement pass: enumerate every phase-1 solution at each depth,
    // keeping only totals that beat the incumbent.
    stopOnFind = false;
    for (let d = firstDepth; d < best && !this.aborted; d++) {
      this.dfs1(start.twist, start.flip, start.slice, 0, d, -1, false, (depth) => consider(depth, 300000));
      if (best <= this.lowerBound) break;
    }
    return bestMoves;
  }
}

// Solve a cube with a total node budget. The two-phase search is tied to
// the U/D axis, so the cube is also solved whole-cube-rotated onto the
// other two axes, and every orientation is tried on the inverse cube as
// well: six decompositions race under fixed shares of the budget and the
// shortest verified answer wins. Returns null only when no pass found a
// solution inside its share (the caller decides the fallback).
export function solveCube(cube, totalBudget) {
  buildTables();
  const searcher = new Searcher();
  let best = null;
  const facelets = cubeToFacelets(cube);
  const inverse = cube.inverse();
  const invFacelets = cubeToFacelets(inverse);

  // One pass: solve one orientation of the cube (rotated and/or
  // inverted) and map the answer back into the original frame.
  const runPass = (rot, useInverse, budget) => {
    let target = useInverse ? inverse : cube;
    if (rot) {
      target = cubeFromFacelets(rotateFacelets(useInverse ? invFacelets : facelets, rot));
      if (!target) return null;
    }
    let moves = searcher.solveOne(target, budget);
    if (!moves) return null;
    if (useInverse) moves = invertSequence(moves);
    if (rot) moves = moves.map((m) => rot.faceOf[(m / 3) | 0] * 3 + (m % 3));
    return moves;
  };

  // [rotation or null, useInverse]
  const configs = [
    [null, false], [ROTATIONS[0], false], [ROTATIONS[1], false],
    [null, true], [ROTATIONS[0], true], [ROTATIONS[1], true],
  ];
  // Stage A: every configuration gets an equal exploration share.
  const exploreShare = Math.floor(totalBudget * 0.06);
  let winner = -1;
  for (let i = 0; i < configs.length; i++) {
    if (best && best.length <= 15) break; // already at the practical floor
    const moves = runPass(configs[i][0], configs[i][1], exploreShare);
    if (moves && (!best || moves.length < best.length)) {
      best = moves;
      winner = i;
    }
  }
  // Stage B: the winning configuration gets the rest of the budget to
  // deepen its own search (it re-traces its exploration prefix, then
  // improves past it). If no configuration produced anything, the
  // plain orientation gets the rest on its own: a solution at any
  // length is worth far more than none.
  if (!best || best.length > 15) {
    const w = winner >= 0 ? winner : 0;
    const rest = totalBudget - exploreShare * configs.length;
    const moves = runPass(configs[w][0], configs[w][1], rest);
    if (moves && (!best || moves.length < best.length)) best = moves;
  }
  if (best) {
    const check = cube.clone().applyMoves(best);
    if (!check.isSolved()) return null; // never hand back a wrong answer
  }
  return best;
}
