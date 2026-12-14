// Cabeça APROXIMADA atrás da malha do rosto.
// A foto só mostra a frente: crânio, laterais e pescoço são uma forma genérica
// (elipsoide) costurada no contorno do rosto, sem textura inventada.

import { FACE_OVAL } from "./faceMap";

const SUB = 2; // subdivisões por aresta do contorno
export const HEAD_SEG = FACE_OVAL.length * SUB; // 72 pontos por anel
export const HEAD_RINGS = 20; // anéis do contorno até a nuca
const NECK_SEG = 32;
const NECK_RINGS = 7;

export interface HeadParams {
  // referencial do próprio rosto (a foto pode estar girada): origem + eixos
  O: [number, number, number];
  X: [number, number, number];
  Y: [number, number, number];
  Z: [number, number, number];
  // valores abaixo em coordenadas locais
  C: [number, number, number];
  a: number; // meia largura
  bUp: number;
  bDown: number;
  cFront: number;
  cBack: number;
  f: [number, number, number]; // direção "frente" do contorno a partir do centro
  neck: { cx: number; cz: number; rx: number; rz: number; top: number; bottom: number };
}

export interface HeadTopology {
  headCount: number;
  neckCount: number;
  headIndex: Uint16Array;
  neckIndex: Uint16Array;
  headEdges: Uint16Array;
  neckEdges: Uint16Array;
}

type V3 = [number, number, number];
const P = (pos: ArrayLike<number>, i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!] as V3;
const norm = (v: number[]) => {
  const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / l, v[1]! / l, v[2]! / l] as V3;
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function toLocal(p: HeadParams | Pick<HeadParams, "O" | "X" | "Y" | "Z">, w: V3): V3 {
  const d = sub(w, p.O);
  return [dot(d, p.X), dot(d, p.Y), dot(d, p.Z)];
}

/** Parâmetros fixos da cabeça, a partir da malha do rosto SEM simulação (altura testa→queixo = 2). */
export function headParams(base: ArrayLike<number>): HeadParams {
  const lw = P(base, 234),
    rw = P(base, 454);
  // referencial do rosto: X entre as laterais, Y do queixo para a testa, Z para fora do rosto
  const X = norm(sub(rw, lw));
  const up = sub(P(base, 10), P(base, 152));
  const Y = norm(sub(up, X.map((v) => v * dot(up, X)) as V3));
  let Z = cross(X, Y);
  const O: V3 = [(lw[0] + rw[0]) / 2, (lw[1] + rw[1]) / 2, (lw[2] + rw[2]) / 2];
  if (dot(sub(P(base, 1), O), Z) < 0) Z = [-Z[0], -Z[1], -Z[2]];
  const fr = { O, X, Y, Z };
  const L = (i: number) => toLocal(fr, P(base, i));
  const l = L(234),
    r = L(454),
    top = L(10),
    chin = L(152),
    nasion = L(168);
  const hw = Math.abs(r[0] - l[0]) / 2;
  // centro do crânio: linha média, um pouco acima da raiz do nariz, ~1,1 altura-de-rosto/2 atrás dela
  const C: V3 = [0, nasion[1] + 0.05, nasion[2] - 1.1];
  const a = Math.max(hw * 1.05, 0.8);
  const bUp = top[1] - C[1] + 0.6;
  const bDown = (C[1] - chin[1]) * 0.8;
  const cFront = Math.max(0.9, nasion[2] - C[2] + 0.05);
  const cBack = 1.15;
  const m = [0, 0, 0];
  for (const i of FACE_OVAL) {
    const q = sub(L(i), C);
    m[0] += q[0];
    m[1] += q[1];
    m[2] += q[2];
  }
  const f = norm(m);
  return {
    O,
    X,
    Y,
    Z,
    C,
    a,
    bUp,
    bDown,
    cFront,
    cBack,
    f,
    neck: {
      cx: 0,
      cz: C[2] + 0.02,
      rx: hw * 0.6,
      rz: hw * 0.68,
      top: C[1] - bDown * 0.5,
      bottom: C[1] - bDown - 2.6,
    },
  };
}

function put(p: HeadParams, out: Float32Array, o: number, x: number, y: number, z: number) {
  out[o] = p.O[0] + p.X[0] * x + p.Y[0] * y + p.Z[0] * z;
  out[o + 1] = p.O[1] + p.X[1] * x + p.Y[1] * y + p.Z[1] * z;
  out[o + 2] = p.O[2] + p.X[2] * x + p.Y[2] * y + p.Z[2] * z;
}

function ellR(p: HeadParams, d: V3) {
  const b = d[1] > 0 ? p.bUp : p.bDown;
  const c = d[2] > 0 ? p.cFront : p.cBack;
  return 1 / Math.sqrt((d[0] / p.a) ** 2 + (d[1] / b) ** 2 + (d[2] / c) ** 2);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function headTopology(): HeadTopology {
  const S = HEAD_SEG,
    K = HEAD_RINGS;
  const headCount = S * K + 1;
  const pole = S * K;
  const idx: number[] = [];
  const edges: number[] = [];
  for (let k = 0; k < K; k++) {
    for (let j = 0; j < S; j++) {
      const a = k * S + j,
        b = k * S + ((j + 1) % S);
      if (k < K - 1) {
        const c = (k + 1) * S + j,
          d = (k + 1) * S + ((j + 1) % S);
        idx.push(a, c, b, b, c, d);
      } else idx.push(a, pole, b);
      // anéis (a cada 2) e meridianos (a cada 3 pontos do contorno)
      if (k > 0 && k % 2 === 0) edges.push(a, b);
      if (j % 3 === 0) edges.push(a, k < K - 1 ? (k + 1) * S + j : pole);
    }
  }
  const nIdx: number[] = [];
  const nEdges: number[] = [];
  for (let k = 0; k < NECK_RINGS; k++)
    for (let j = 0; j < NECK_SEG; j++) {
      const a = k * NECK_SEG + j,
        b = k * NECK_SEG + ((j + 1) % NECK_SEG);
      if (k < NECK_RINGS - 1) {
        const c = a + NECK_SEG,
          d = b + NECK_SEG;
        nIdx.push(a, c, b, b, c, d);
        if (j % 2 === 0) nEdges.push(a, c);
      }
      if (k > 0) nEdges.push(a, b);
    }
  return {
    headCount,
    neckCount: NECK_SEG * NECK_RINGS,
    headIndex: new Uint16Array(idx),
    neckIndex: new Uint16Array(nIdx),
    headEdges: new Uint16Array(edges),
    neckEdges: new Uint16Array(nEdges),
  };
}

/** Preenche as posições da cabeça a partir do contorno atual do rosto (acompanha a simulação). */
export function buildHead(face: ArrayLike<number>, p: HeadParams, out: Float32Array) {
  const S = HEAD_SEG,
    K = HEAD_RINGS;
  const back: V3 = [0, 0, -1]; // nuca, atrás do centro do crânio
  for (let j = 0; j < S; j++) {
    const i0 = FACE_OVAL[Math.floor(j / SUB)]!;
    const i1 = FACE_OVAL[(Math.floor(j / SUB) + 1) % FACE_OVAL.length]!;
    const u = (j % SUB) / SUB;
    const a = toLocal(p, P(face, i0)),
      b = toLocal(p, P(face, i1));
    const bp = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const v = [bp[0]! - p.C[0], bp[1]! - p.C[1], bp[2]! - p.C[2]];
    const r0 = Math.hypot(v[0]!, v[1]!, v[2]!);
    const d0 = norm(v);
    // ângulo entre a direção do contorno e a nuca
    const cosT = Math.max(-1, Math.min(1, d0[0] * back[0] + d0[1] * back[1] + d0[2] * back[2]));
    const om = Math.acos(cosT);
    const so = Math.sin(om) || 1e-6;
    for (let k = 0; k < K; k++) {
      const t = k / K;
      let d: V3;
      if (k === 0) d = d0;
      else {
        const w0 = Math.sin((1 - t) * om) / so,
          w1 = Math.sin(t * om) / so;
        d = norm([d0[0] * w0 + back[0] * w1, d0[1] * w0 + back[1] * w1, d0[2] * w0 + back[2] * w1]);
      }
      const re = ellR(p, d);
      const rr = r0 + (re - r0) * smooth(0, 0.3, t);
      const o = (k * S + j) * 3;
      if (k === 0) put(p, out, o, bp[0]!, bp[1]!, bp[2]!);
      else put(p, out, o, p.C[0] + d[0] * rr, p.C[1] + d[1] * rr, p.C[2] + d[2] * rr);
    }
  }
  const pr = ellR(p, back);
  put(p, out, S * K * 3, p.C[0] + back[0] * pr, p.C[1] + back[1] * pr, p.C[2] + back[2] * pr);
}

export function buildNeck(p: HeadParams, out: Float32Array) {
  const n = p.neck;
  for (let k = 0; k < NECK_RINGS; k++) {
    const t = k / (NECK_RINGS - 1);
    const y = n.top + (n.bottom - n.top) * t;
    const flare = 1 + 0.18 * smooth(0.55, 1, t);
    const fwd = 0.12 * t; // o pescoço desce levemente para a frente
    for (let j = 0; j < NECK_SEG; j++) {
      const ang = (j / NECK_SEG) * Math.PI * 2;
      const o = (k * NECK_SEG + j) * 3;
      put(p, out, o, n.cx + Math.cos(ang) * n.rx * flare, y, n.cz + fwd + Math.sin(ang) * n.rz * flare);
    }
  }
}
