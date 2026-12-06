// Cubie model of the 3x3x3 cube, written for this solver.
//
// A cube state is four arrays: cp/co hold the permutation and twist of the
// eight corners, ep/eo the permutation and flip of the twelve edges.
// Corner order: URF UFL ULB UBR DFR DLF DBL DRB.
// Edge order:   UR UF UL UB DR DF DL DB FR FL BL BR.
// A move number is face * 3 + power, faces in the order U R F D L B and
// powers 0 = clockwise quarter, 1 = half turn, 2 = counter-clockwise
// quarter, so the 18 moves are U U2 U' R R2 R' ... B B2 B'.

export const FACE_NAMES = 'URFDLB';

// The six clockwise quarter turns as cubie permutations. Applying move m
// to state s gives, for every position i:
//   cp'[i] = s.cp[m.cp[i]],  co'[i] = (s.co[m.cp[i]] + m.co[i]) mod 3
// and the same shape for edges with mod 2. The tables below are the
// standard cubie definitions of the face turns.
const QUARTER = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

function compose(a, b) {
  // The state of applying a first, then b, to a solved cube.
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[i] = a.cp[b.cp[i]];
    co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[i] = a.ep[b.ep[i]];
    eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return { cp, co, ep, eo };
}

const IDENTITY = {
  cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

// MOVES[m] is the cubie state of move m applied to a solved cube.
export const MOVES = [];
for (let f = 0; f < 6; f++) {
  let cur = IDENTITY;
  for (let p = 0; p < 3; p++) {
    cur = compose(cur, QUARTER[f]);
    MOVES.push(cur);
  }
}

export class CubieCube {
  constructor(cp, co, ep, eo) {
    this.cp = cp ? cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = co ? co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = ep ? ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = eo ? eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new CubieCube(this.cp, this.co, this.ep, this.eo);
  }

  applyMove(m) {
    const mv = MOVES[m];
    const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
    for (let i = 0; i < 8; i++) {
      cp[i] = this.cp[mv.cp[i]];
      co[i] = (this.co[mv.cp[i]] + mv.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      ep[i] = this.ep[mv.ep[i]];
      eo[i] = (this.eo[mv.ep[i]] + mv.eo[i]) % 2;
    }
    this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    return this;
  }

  applyMoves(list) {
    for (const m of list) this.applyMove(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  // The inverse state: applying it after this cube restores the solved cube.
  inverse() {
    const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
    for (let i = 0; i < 8; i++) {
      cp[this.cp[i]] = i;
      co[this.cp[i]] = (3 - this.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      ep[this.ep[i]] = i;
      eo[this.ep[i]] = this.eo[i];
    }
    return new CubieCube(cp, co, ep, eo);
  }
}

// Facelet layout of cube.txt: faces U R F D L B, nine facelets each, row by
// row as the face is seen from outside (U's picture has F at the bottom,
// D's picture has F at the top). The tables give, per cubie position, the
// facelet indices of its stickers, the U/D (resp. first-named) sticker
// first; a cubie's own colours are listed in the same cyclic order.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export function cubeFromFacelets(s) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  const cube = new CubieCube();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const c1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const c2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    let j = -1;
    for (let k = 0; k < 8; k++) {
      if (CORNER_COLOR[k][0] === s[CORNER_FACELET[i][ori]] && CORNER_COLOR[k][1] === c1 && CORNER_COLOR[k][2] === c2) { j = k; break; }
    }
    if (j < 0) return null;
    cube.cp[i] = j;
    cube.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = -1, o = 0;
    for (let k = 0; k < 12; k++) {
      if (EDGE_COLOR[k][0] === a && EDGE_COLOR[k][1] === b) { j = k; o = 0; break; }
      if (EDGE_COLOR[k][0] === b && EDGE_COLOR[k][1] === a) { j = k; o = 1; break; }
    }
    if (j < 0) return null;
    cube.ep[i] = j;
    cube.eo[i] = o;
  }
  return cube;
}

export function cubeToFacelets(cube) {
  const out = new Array(54);
  for (let f = 0; f < 6; f++) out[9 * f + 4] = FACE_NAMES[f];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + cube.co[i]) % 3]] = CORNER_COLOR[cube.cp[i]][n];
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + cube.eo[i]) % 2]] = EDGE_COLOR[cube.ep[i]][n];
  }
  return out.join('');
}

// ---- whole-cube rotations ----
// Each facelet sits at a 3D position with an outward normal; a rotation
// of the whole cube moves every sticker to the facelet whose position
// and normal are the rotated ones. The frames below give, per face, the
// normal, the direction of increasing row and of increasing column in
// the face's own picture (the layout cube.txt uses).
const FACE_FRAME = [
  { n: [0, 1, 0], row: [0, 0, 1], col: [1, 0, 0] },   // U: F at the bottom
  { n: [1, 0, 0], row: [0, -1, 0], col: [0, 0, -1] }, // R: F at the left
  { n: [0, 0, 1], row: [0, -1, 0], col: [1, 0, 0] },  // F
  { n: [0, -1, 0], row: [0, 0, -1], col: [1, 0, 0] }, // D: F at the top
  { n: [-1, 0, 0], row: [0, -1, 0], col: [0, 0, 1] }, // L: B at the left
  { n: [0, 0, -1], row: [0, -1, 0], col: [-1, 0, 0] },// B: R at the left
];
const FACELET_POS = [];
const FACELET_NORMAL = [];
for (let f = 0; f < 6; f++) {
  const { n, row, col } = FACE_FRAME[f];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      FACELET_POS.push([
        n[0] + row[0] * (r - 1) + col[0] * (c - 1),
        n[1] + row[1] * (r - 1) + col[1] * (c - 1),
        n[2] + row[2] * (r - 1) + col[2] * (c - 1),
      ]);
      FACELET_NORMAL.push(n);
    }
  }
}

// A rotation is returned as { perm, faceOf }: perm[i] is where the
// sticker at facelet i moves to, and faceOf[g] is the original face
// whose centre lands on face g (so a turn of face g of the rotated cube
// is a turn of face faceOf[g] of the original).
function makeRotation(fn) {
  const index = new Map();
  for (let i = 0; i < 54; i++) index.set(FACELET_POS[i].join(',') + '|' + FACELET_NORMAL[i].join(','), i);
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const p = fn(FACELET_POS[i]);
    const n = fn(FACELET_NORMAL[i]);
    perm[i] = index.get(p.join(',') + '|' + n.join(','));
  }
  const faceOf = new Array(6);
  for (let f = 0; f < 6; f++) faceOf[(perm[9 * f + 4] / 9) | 0] = f;
  return { perm, faceOf };
}

// Rotations carrying the U/D axis onto the other two axes, so the
// two-phase search can run with any of the three axes as its H axis.
export const ROTATIONS = [
  makeRotation(([x, y, z]) => [y, -x, z]), // U/D axis -> R/L axis
  makeRotation(([x, y, z]) => [x, z, -y]), // U/D axis -> F/B axis
];

export function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[rot.perm[i]] = s[i];
  return out.join('');
}

const POWER_SUFFIX = ['', '2', "'"];
export const moveName = (m) => FACE_NAMES[(m / 3) | 0] + POWER_SUFFIX[m % 3];

// The move that undoes move m: powers run 0, 1, 2 for one, two and three
// quarter turns, so the undoing power is (2 - power) mod 3.
export const inverseMove = (m) => ((m / 3) | 0) * 3 + ((2 - (m % 3) + 3) % 3);

export function invertSequence(list) {
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i++) out[i] = inverseMove(list[list.length - 1 - i]);
  return out;
}
