// Motor facial: transforma os 468 pontos detectados em uma malha 3D texturizada
// e aplica deformações ILUSTRATIVAS por região (não é medição clínica).

import { CANON_TRIS, CANON_VERTS } from "./canonicalFace";
import type { RegionKey } from "./db";

export const N = 468;

export interface RegionDef {
  key: RegionKey;
  label: string;
  hint: string;
  anchors: number[];
  sigma: number; // raio de influência (unidades do rosto; altura do rosto = 2)
  amp: number; // deslocamento máximo
  tone?: number; // clareamento máximo (olheiras)
}

// Índices dos pontos do Face Mesh por região
const LIPS = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 78, 191, 80, 81,
  82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];
const MALAR_D = [50, 101, 118, 117, 123, 116, 147, 187, 205, 36, 100, 119];
const MALAR_E = [280, 330, 347, 346, 352, 345, 376, 411, 425, 266, 329, 348];
const MANDIBULA_D = [58, 172, 136, 150, 149, 132, 215, 138, 135, 169, 170];
const MANDIBULA_E = [288, 397, 365, 379, 378, 361, 435, 367, 364, 394, 395];
const QUEIXO = [152, 148, 377, 175, 199, 200, 171, 396, 208, 428, 32, 262];
const NARIZ = [1, 2, 4, 5, 19, 94, 45, 275, 44, 274, 195, 3, 248];
const OLHEIRA_D = [111, 117, 118, 119, 120, 121, 228, 229, 230, 231, 232, 233, 22, 23, 24, 110, 25];
const OLHEIRA_E = [340, 346, 347, 348, 349, 350, 448, 449, 450, 451, 452, 453, 252, 253, 254, 339, 255];

export const REGIONS: RegionDef[] = [
  { key: "labios", label: "Lábios", hint: "Volume e contorno", anchors: LIPS, sigma: 0.07, amp: 0.07 },
  { key: "malar", label: "Maçãs do rosto", hint: "Projeção malar", anchors: [...MALAR_D, ...MALAR_E], sigma: 0.13, amp: 0.09 },
  { key: "mandibula", label: "Contorno mandibular", hint: "Definição da linha da mandíbula", anchors: [...MANDIBULA_D, ...MANDIBULA_E], sigma: 0.11, amp: 0.07 },
  { key: "queixo", label: "Queixo", hint: "Projeção do mento", anchors: QUEIXO, sigma: 0.12, amp: 0.1 },
  { key: "nariz", label: "Ponta do nariz", hint: "Elevação suave da ponta", anchors: NARIZ, sigma: 0.08, amp: 0.05 },
  { key: "olheiras", label: "Olheiras", hint: "Suavizar sombra abaixo dos olhos", anchors: [...OLHEIRA_D, ...OLHEIRA_E], sigma: 0.05, amp: 0.02, tone: 0.32 },
];

export interface FaceModel {
  base: Float32Array; // posições sem simulação
  uv: Float32Array;
  index: Uint16Array;
  weights: Record<RegionKey, Float32Array>;
  dirs: Record<RegionKey, Float32Array>;
  center: [number, number, number];
}

/**
 * landmarks: array plano (x,y,z normalizados pela imagem)
 * aspect: largura/altura da imagem
 */
export function buildFaceModel(landmarks: ArrayLike<number>, aspect: number): FaceModel {
  const base = new Float32Array(N * 3);
  const uv = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const x = landmarks[i * 3]!;
    const y = landmarks[i * 3 + 1]!;
    const z = landmarks[i * 3 + 2]!;
    base[i * 3] = (x - 0.5) * aspect;
    base[i * 3 + 1] = -(y - 0.5);
    base[i * 3 + 2] = -z * aspect;
    uv[i * 2] = x;
    uv[i * 2 + 1] = 1 - y;
  }
  // centraliza e normaliza: altura testa(10)→queixo(152) = 2 unidades
  const t = 10 * 3;
  const c = 152 * 3;
  const h = Math.hypot(base[t]! - base[c]!, base[t + 1]! - base[c + 1]!, base[t + 2]! - base[c + 2]!) || 1;
  const s = 2 / h;
  // centro = meio da caixa vista de frente (x,y) e média da profundidade (z)
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    cz = 0;
  for (let i = 0; i < N; i++) {
    const x = base[i * 3]!,
      y = base[i * 3 + 1]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    cz += base[i * 3 + 2]!;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  cz /= N;
  for (let i = 0; i < N; i++) {
    base[i * 3] = (base[i * 3]! - cx) * s;
    base[i * 3 + 1] = (base[i * 3 + 1]! - cy) * s;
    base[i * 3 + 2] = (base[i * 3 + 2]! - cz) * s;
  }

  const weights = {} as Record<RegionKey, Float32Array>;
  const dirs = {} as Record<RegionKey, Float32Array>;
  const P = (i: number) => [base[i * 3]!, base[i * 3 + 1]!, base[i * 3 + 2]!] as const;
  const centroid = (ids: number[]) => {
    const a = [0, 0, 0];
    ids.forEach((i) => {
      const p = P(i);
      a[0]! += p[0];
      a[1]! += p[1];
      a[2]! += p[2];
    });
    return a.map((v) => v / ids.length) as [number, number, number];
  };
  const lipC = centroid(LIPS);
  const faceMidX = (P(234)[0] + P(454)[0]) / 2;

  for (const r of REGIONS) {
    const w = new Float32Array(N);
    const d = new Float32Array(N * 3);
    const two = 2 * r.sigma * r.sigma;
    for (let i = 0; i < N; i++) {
      const p = P(i);
      let best = 0;
      for (const a of r.anchors) {
        const q = P(a);
        const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        const v = Math.exp(-dd / two);
        if (v > best) best = v;
      }
      w[i] = best < 0.02 ? 0 : best;
      let dx = 0,
        dy = 0,
        dz = 0;
      const side = p[0] >= faceMidX ? 1 : -1;
      switch (r.key) {
        case "labios": {
          // expande a partir do centro da boca e projeta para frente
          dx = (p[0] - lipC[0]) * 1.1;
          dy = (p[1] - lipC[1]) * 2.2;
          dz = 0.55;
          break;
        }
        case "malar":
          dx = 0.35 * side;
          dy = 0.35;
          dz = 0.9;
          break;
        case "mandibula":
          dx = 0.9 * side;
          dy = -0.35;
          dz = 0.15;
          break;
        case "queixo":
          dx = 0;
          dy = -0.45;
          dz = 0.9;
          break;
        case "nariz":
          dx = 0;
          dy = 0.8;
          dz = -0.2;
          break;
        case "olheiras":
          dx = 0;
          dy = 0;
          dz = 1;
          break;
      }
      const len = Math.hypot(dx, dy, dz) || 1;
      d[i * 3] = dx / len;
      d[i * 3 + 1] = dy / len;
      d[i * 3 + 2] = dz / len;
    }
    weights[r.key] = w;
    dirs[r.key] = d;
  }

  return { base, uv, index: CANON_TRIS, weights, dirs, center: [0, 0, 0] };
}

/** Aplica a simulação (valores 0–100 por região) e devolve posições + cores. */
export function applySimulation(
  m: FaceModel,
  sim: Partial<Record<RegionKey, number>>,
  outPos: Float32Array,
  outColor: Float32Array,
) {
  outPos.set(m.base);
  outColor.fill(1);
  for (const r of REGIONS) {
    const v = (sim[r.key] ?? 0) / 100;
    if (!v) continue;
    const w = m.weights[r.key];
    const d = m.dirs[r.key];
    const k = v * r.amp;
    for (let i = 0; i < N; i++) {
      const wi = w[i]!;
      if (!wi) continue;
      outPos[i * 3] = outPos[i * 3]! + d[i * 3]! * k * wi;
      outPos[i * 3 + 1] = outPos[i * 3 + 1]! + d[i * 3 + 1]! * k * wi;
      outPos[i * 3 + 2] = outPos[i * 3 + 2]! + d[i * 3 + 2]! * k * wi;
      if (r.tone) {
        const t = 1 + r.tone * v * wi;
        outColor[i * 3] = outColor[i * 3]! * t;
        outColor[i * 3 + 1] = outColor[i * 3 + 1]! * t * 0.985;
        outColor[i * 3 + 2] = outColor[i * 3 + 2]! * t * 0.97;
      }
    }
  }
}

// ---------- Malha canônica (para o emblema animado) ----------
export function canonicalEdges(): Uint16Array {
  const set = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i < CANON_TRIS.length; i += 3) {
    const a = CANON_TRIS[i]!,
      b = CANON_TRIS[i + 1]!,
      c = CANON_TRIS[i + 2]!;
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const k = u < v ? u * 1000 + v : v * 1000 + u;
      if (!set.has(k)) {
        set.add(k);
        out.push(u, v);
      }
    }
  }
  return new Uint16Array(out);
}

export { CANON_VERTS };
