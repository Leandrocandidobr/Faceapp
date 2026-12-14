// Mapa facial 2D e "pontos de atenção" visuais.
// Tudo é calculado no aparelho, a partir dos 468 pontos e dos pixels da foto de frente.
// São marcações INDICATIVAS para apoiar a conversa: não são medidas, notas nem diagnóstico.

import type { RegionKey, ZoneKey } from "./db";

export type Pt = [number, number];

export interface ZoneDef {
  key: ZoneKey;
  label: string;
  color: string; // cor de destaque no mapa
  /** contornos em índices de pontos; "hull" = envoltória convexa dos pontos */
  shapes: { ids: number[]; hull?: boolean; band?: number }[];
  /** onde fica o rótulo (índice do ponto) */
  labelAt: number;
  sliders: RegionKey[];
}

// Contorno externo do rosto (sentido horário a partir do topo da testa)
export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const JAW = [132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361];
const LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];

export const ZONES: ZoneDef[] = [
  {
    key: "testa",
    label: "Testa",
    color: "#b7833a",
    shapes: [{ ids: [54, 103, 67, 109, 10, 338, 297, 332, 284, 300, 293, 334, 296, 336, 9, 107, 66, 105, 63, 70] }],
    labelAt: 151,
    sliders: [],
  },
  {
    key: "olhos",
    label: "Olhos e olheiras",
    color: "#7d6bb3",
    shapes: [
      { ids: [33, 7, 163, 144, 145, 153, 154, 155, 133, 243, 244, 128, 121, 120, 119, 118, 117, 111, 35, 130, 226], hull: true },
      { ids: [263, 249, 390, 373, 374, 380, 381, 382, 362, 463, 464, 357, 350, 349, 348, 347, 346, 340, 265, 359, 446], hull: true },
    ],
    labelAt: 230,
    sliders: ["olheiras"],
  },
  {
    key: "macas",
    label: "Maçãs do rosto",
    color: "#c4708a",
    shapes: [
      { ids: [116, 123, 147, 187, 205, 36, 101, 50, 118, 117, 111], hull: true },
      { ids: [345, 352, 376, 411, 425, 266, 330, 280, 347, 346, 340], hull: true },
    ],
    labelAt: 425,
    sliders: ["malar"],
  },
  {
    key: "nariz",
    label: "Nariz",
    color: "#5f8f7a",
    shapes: [{ ids: [168, 193, 417, 122, 351, 196, 419, 236, 456, 129, 358, 64, 294, 98, 327, 2, 94, 19, 1, 4, 5, 195, 197, 6, 49, 279], hull: true }],
    labelAt: 4,
    sliders: ["nariz"],
  },
  {
    key: "labios",
    label: "Lábios",
    color: "#b04a6b",
    shapes: [{ ids: LIPS_OUT }],
    labelAt: 17,
    sliders: ["labios"],
  },
  {
    key: "mandibula",
    label: "Mandíbula e queixo",
    color: "#4f2d58",
    shapes: [{ ids: JAW, band: 0.2 }],
    labelAt: 152,
    sliders: ["mandibula", "queixo"],
  },
];

// regiões auxiliares usadas só no cálculo (não aparecem no mapa)
const MALAR_REF_D = [117, 118, 101, 50, 123, 116, 111]; // maçã alta, pele lisa de referência
const MALAR_REF_E = [346, 347, 330, 280, 352, 345, 340];
const OLHEIRA_D = [110, 24, 23, 22, 26, 112, 31, 228, 229, 230, 231, 232, 233];
const OLHEIRA_E = [339, 254, 253, 252, 256, 341, 261, 448, 449, 450, 451, 452, 453];
const GLABELA = [55, 107, 9, 336, 285, 8, 168, 193, 417];
const TESTA_ALTA = [54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 21, 71, 68, 104, 69, 108, 151, 337, 299, 333, 298, 301];
const SULCO_D = [203, 206, 216, 92, 165, 98, 129, 142, 36, 205, 207, 57, 186];
const SULCO_E = [423, 426, 436, 322, 391, 327, 358, 371, 266, 425, 427, 287, 410];

// ---------- geometria ----------
export function lmPx(lm: ArrayLike<number>, w: number, h: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < 468; i++) out.push([lm[i * 3]! * w, lm[i * 3 + 1]! * h]);
  return out;
}

export function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (up.length >= 2 && cross(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Polígonos (em px) de cada zona do mapa. */
export function zonePolygons(P: Pt[]): Record<ZoneKey, Pt[][]> {
  const out = {} as Record<ZoneKey, Pt[][]>;
  const center = P[4]!;
  for (const z of ZONES) {
    out[z.key] = z.shapes.map((s) => {
      const pts = s.ids.map((i) => P[i]!);
      if (s.hull) return hull(pts);
      if (s.band) {
        // faixa ao longo da linha da mandíbula: contorno + contorno puxado para dentro
        const inner = [...pts].reverse().map((p) => [p[0] + (center[0] - p[0]) * s.band!, p[1] + (center[1] - p[1]) * s.band!] as Pt);
        return pts.concat(inner);
      }
      return pts;
    });
  }
  return out;
}

export function pointInPoly(x: number, y: number, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
  }
  return inside;
}

// ---------- qualidade da foto para os pontos ----------
export interface MapQuality {
  ok: boolean; // pode mostrar pontos
  symmetryOk: boolean; // rosto de frente o bastante para comparar lados
  yawDeg: number;
  rollDeg: number;
  pitch: number;
  reason?: string;
}

export function assessForMap(lm: ArrayLike<number>, w: number, h: number, light: number, lightOk: boolean): MapQuality {
  const L = (i: number) => [lm[i * 3]! * w, lm[i * 3 + 1]! * h, lm[i * 3 + 2]! * w] as const;
  const l = L(234),
    r = L(454);
  const yawDeg = (Math.atan2(r[2] - l[2], r[0] - l[0]) * 180) / Math.PI;
  const e1 = L(33),
    e2 = L(263);
  const rollDeg = (Math.atan2(e2[1] - e1[1], e2[0] - e1[0]) * 180) / Math.PI;
  const eyeY = (e1[1] + e2[1]) / 2;
  const chin = L(152),
    nose = L(1),
    top = L(10);
  const pitch = (nose[1] - eyeY) / Math.max(1, chin[1] - eyeY);
  const faceH = Math.abs(chin[1] - top[1]);
  const q: MapQuality = { ok: true, symmetryOk: true, yawDeg, rollDeg, pitch };
  const fail = (reason: string) => ({ ...q, ok: false, symmetryOk: false, reason });
  if (!lightOk) return fail(light < 128 ? "A foto está escura." : "A foto está muito clara ou estourada.");
  if (faceH < 180) return fail("O rosto ficou pequeno na foto. Aproxime a câmera.");
  if (faceH / h < 0.3) return fail("O rosto ficou longe da câmera. Aproxime um pouco.");
  if (Math.abs(yawDeg) > 22) return fail("O rosto está virado para o lado.");
  if (Math.abs(rollDeg) > 15) return fail("A cabeça está inclinada.");
  if (pitch < 0.3 || pitch > 0.52) return fail(pitch < 0.3 ? "O queixo está levantado." : "O queixo está abaixado.");
  if (Math.abs(yawDeg) > 12) q.symmetryOk = false;
  return q;
}

// ---------- pontos de atenção ----------
export type Nivel = "observar" | "sem_destaque" | "nao_avaliado";

export interface AttentionFinding {
  zone: ZoneKey;
  nivel: Nivel;
  texto: string; // frase curta e qualitativa
  sugestao?: string; // genérica, sem dose
}

export interface Pixels {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

const SUGESTAO: Partial<Record<ZoneKey, string>> = {
  olhos: "Considerar conversar sobre a região das olheiras.",
  macas: "Considerar conversar sobre as maçãs do rosto.",
  nariz: "Considerar conversar sobre a ponta do nariz.",
  labios: "Considerar conversar sobre volume e contorno dos lábios.",
  mandibula: "Considerar conversar sobre contorno da mandíbula e queixo.",
};

function srgbToL(r: number, g: number, b: number) {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const Y = 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
}

interface Stats {
  n: number;
  L: number;
  rgb: [number, number, number];
  edgeH: number; // energia de bordas quase horizontais
  edgeV: number; // energia de bordas quase verticais
  edgeO: number; // energia de bordas oblíquas
  edge: number;
}

/** Estatísticas de cor e de bordas dentro de um polígono (px na escala da imagem `px`). */
function regionStats(px: Pixels, gray: Float32Array, polys: Pt[][]): Stats {
  const { width: W, height: H, data } = px;
  let n = 0,
    sL = 0,
    sr = 0,
    sg = 0,
    sb = 0,
    eh = 0,
    ev = 0,
    eo = 0,
    ea = 0;
  for (const poly of polys) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    x0 = Math.max(1, Math.floor(x0));
    y0 = Math.max(1, Math.floor(y0));
    x1 = Math.min(W - 2, Math.ceil(x1));
    y1 = Math.min(H - 2, Math.ceil(y1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!pointInPoly(x + 0.5, y + 0.5, poly)) continue;
        const i = (y * W + x) * 4;
        const r = data[i]!,
          g = data[i + 1]!,
          b = data[i + 2]!;
        n++;
        sr += r;
        sg += g;
        sb += b;
        sL += srgbToL(r, g, b);
        const k = y * W + x;
        // Sobel
        const gx =
          gray[k - W + 1]! + 2 * gray[k + 1]! + gray[k + W + 1]! - gray[k - W - 1]! - 2 * gray[k - 1]! - gray[k + W - 1]!;
        const gy =
          gray[k + W - 1]! + 2 * gray[k + W]! + gray[k + W + 1]! - gray[k - W - 1]! - 2 * gray[k - W]! - gray[k - W + 1]!;
        const m = Math.hypot(gx, gy);
        ea += m;
        const ax = Math.abs(gx),
          ay = Math.abs(gy);
        // borda horizontal = gradiente vertical dominante
        if (ay > 2 * ax) eh += m;
        else if (ax > 2 * ay) ev += m;
        else eo += m;
      }
    }
  }
  const d = Math.max(1, n);
  return { n, L: sL / d, rgb: [sr / d, sg / d, sb / d], edgeH: eh / d, edgeV: ev / d, edgeO: eo / d, edge: ea / d };
}

function grayOf(px: Pixels) {
  const { width: W, height: H, data } = px;
  const g0 = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) g0[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
  // desfoque leve (3x3) para não contar ruído/compressão como linha
  const g = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const k = y * W + x;
      g[k] =
        (g0[k]! * 4 + (g0[k - 1]! + g0[k + 1]! + g0[k - W]! + g0[k + W]!) * 2 + g0[k - W - 1]! + g0[k - W + 1]! + g0[k + W - 1]! + g0[k + W + 1]!) /
        16;
    }
  return g;
}

export interface Indicadores {
  olheiraDL: number;
  testaH: number;
  glabelaV: number;
  sulco: number;
  testaCor: number;
  olhoAssim: number;
  labioCanto: number;
  labioLado: number;
  labioRazao: number;
  narizDesvio: number;
  mandAssim: number;
  tercoInf: number;
}

/**
 * Calcula os pontos de atenção. `px` deve ser a foto inteira (qualquer escala).
 * Retorna os achados e os indicadores brutos (só para depuração).
 */
export function analyzeFace(
  lm: ArrayLike<number>,
  px: Pixels,
  q: MapQuality,
): { findings: AttentionFinding[]; ind: Indicadores } {
  const P = lmPx(lm, px.width, px.height);
  const gray = grayOf(px);
  const poly = (ids: number[]) => hull(ids.map((i) => P[i]!));

  // referência: pele lisa das maçãs
  const ref = regionStats(px, gray, [poly(MALAR_REF_D), poly(MALAR_REF_E)]);
  const refEdge = Math.max(ref.edge, 6);
  const olh = regionStats(px, gray, [poly(OLHEIRA_D), poly(OLHEIRA_E)]);
  const testa = regionStats(px, gray, [poly(TESTA_ALTA)]);
  const glab = regionStats(px, gray, [poly(GLABELA)]);
  const sulco = regionStats(px, gray, [poly(SULCO_D), poly(SULCO_E)]);

  // geometria "de frente": gira os pontos 3D para desfazer o giro (yaw) e a inclinação (roll)
  const V = (i: number) => [lm[i * 3]! * px.width, lm[i * 3 + 1]! * px.height, lm[i * 3 + 2]! * px.width] as const;
  const o = V(168);
  const l3 = V(234),
    r3 = V(454);
  const yaw = Math.atan2(r3[2] - l3[2], r3[0] - l3[0]);
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const front = (i: number): [number, number, number] => {
    const v = V(i);
    const x = v[0] - o[0],
      y = v[1] - o[1],
      z = v[2] - o[2];
    return [x * cy + z * sy, y, -x * sy + z * cy];
  };
  const f1 = front(33),
    f2 = front(263);
  const roll = Math.atan2(f2[1] - f1[1], f2[0] - f1[0]);
  const c = Math.cos(-roll),
    s = Math.sin(-roll);
  const R = (i: number): Pt => {
    const [x, y] = front(i);
    return [x * c - y * s, x * s + y * c];
  };
  const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const faceW = dist(R(234), R(454));
  // linha média: entre os cantos internos dos olhos e o centro do queixo
  const midTop = R(168);
  const midX = (y: number) => {
    const a = midTop,
      b = R(152);
    return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
  };
  const olhoD = dist(R(159), R(145)) / dist(R(33), R(133));
  const olhoE = dist(R(386), R(374)) / dist(R(263), R(362));
  const olhoAssim = Math.abs(olhoD - olhoE) / Math.max(olhoD, olhoE, 1e-3);
  const mouthW = dist(R(61), R(291));
  const labioCanto = Math.abs(R(61)[1] - R(291)[1]) / mouthW;
  const lc = R(0)[0] * 0.5 + R(17)[0] * 0.5;
  const labioLado = Math.abs(Math.abs(R(61)[0] - lc) - Math.abs(R(291)[0] - lc)) / mouthW;
  const sup = dist(R(0), R(13)),
    inf = dist(R(14), R(17));
  const labioRazao = sup / Math.max(inf, 1e-3);
  const narizDesvio = (Math.abs(R(1)[0] - midX(R(1)[1])) + Math.abs(R(2)[0] - midX(R(2)[1]))) / 2 / dist(R(133), R(362));
  const pares: [number, number][] = [
    [172, 397],
    [136, 365],
    [150, 379],
    [58, 288],
  ];
  const mandAssim =
    pares.reduce((acc, [a, b]) => {
      const da = Math.abs(R(a)[0] - midX(R(a)[1]));
      const db = Math.abs(R(b)[0] - midX(R(b)[1]));
      return acc + Math.abs(da - db);
    }, 0) /
    pares.length /
    faceW;
  const tercoInf = dist(R(2), R(152)) / Math.max(dist(R(168), R(2)), 1e-3);
  const corDist = Math.hypot(testa.rgb[0] - ref.rgb[0], testa.rgb[1] - ref.rgb[1], testa.rgb[2] - ref.rgb[2]);

  const ind: Indicadores = {
    olheiraDL: ref.L - olh.L,
    testaH: testa.edgeH / refEdge,
    glabelaV: glab.edgeV / refEdge,
    sulco: sulco.edge / refEdge,
    testaCor: corDist,
    olhoAssim,
    labioCanto,
    labioLado,
    labioRazao,
    narizDesvio,
    mandAssim,
    tercoInf,
  };

  const F: AttentionFinding[] = [];
  const add = (zone: ZoneKey, nivel: Nivel, texto: string) =>
    F.push({ zone, nivel, texto, sugestao: nivel === "observar" ? SUGESTAO[zone] : undefined });
  const semSim = "Simetria não comparada: o rosto está um pouco girado.";

  // Testa e glabela
  if (corDist > 70) add("testa", "nao_avaliado", "A testa parece coberta por cabelo ou sombra na foto.");
  else if (ind.testaH > 0.75 && ind.glabelaV > 0.65)
    add("testa", "observar", "Linhas aparentes na testa e entre as sobrancelhas.");
  else if (ind.testaH > 0.75) add("testa", "observar", "Linhas horizontais aparentes na testa.");
  else if (ind.glabelaV > 0.65) add("testa", "observar", "Linhas aparentes entre as sobrancelhas.");
  else add("testa", "sem_destaque", "Sem linhas marcadas visíveis nesta foto.");

  // Olhos e olheiras
  {
    const t: string[] = [];
    if (ind.olheiraDL > 9) t.push("Área abaixo dos olhos mais escura que as maçãs.");
    if (q.symmetryOk && olhoAssim > 0.2) t.push("Abertura dos olhos um pouco diferente entre os lados.");
    if (t.length) add("olhos", "observar", t.join(" "));
    else add("olhos", "sem_destaque", ind.olheiraDL > 5 ? "Leve diferença de tom abaixo dos olhos." : "Tom abaixo dos olhos parecido com o das maçãs.");
  }

  // Maçãs e sulco nasolabial
  if (ind.sulco > 1.45) add("macas", "observar", "Sulco entre nariz e boca aparente na foto.");
  else add("macas", "sem_destaque", "Sulco entre nariz e boca discreto nesta foto.");

  // Nariz
  if (!q.symmetryOk) add("nariz", "nao_avaliado", semSim);
  else if (narizDesvio > 0.1) add("nariz", "observar", "Ponta do nariz levemente fora do eixo central.");
  else add("nariz", "sem_destaque", "Nariz alinhado ao eixo central do rosto.");

  // Lábios
  {
    const t: string[] = [];
    if (q.symmetryOk && (labioCanto > 0.06 || labioLado > 0.1)) t.push("Cantos da boca em alturas ou larguras diferentes.");
    if (labioRazao < 0.4) t.push("Lábio superior bem mais fino que o inferior.");
    if (t.length) add("labios", "observar", t.join(" "));
    else add("labios", "sem_destaque", q.symmetryOk ? "Contorno dos lábios equilibrado nesta foto." : "Proporção dos lábios equilibrada. " + semSim);
  }

  // Mandíbula e queixo
  {
    const t: string[] = [];
    if (q.symmetryOk && mandAssim > 0.06) t.push("Linha da mandíbula diferente entre os lados.");
    if (tercoInf < 0.9) t.push("Terço inferior do rosto mais curto que o médio.");
    if (t.length) add("mandibula", "observar", t.join(" "));
    else add("mandibula", "sem_destaque", q.symmetryOk ? "Contorno e proporção do queixo equilibrados." : "Proporção do queixo equilibrada. " + semSim);
  }

  return { findings: F, ind };
}

/** Cor média de pele (maçãs), para pintar a cabeça aproximada. */
export function skinTone(lm: ArrayLike<number>, px: Pixels): [number, number, number] {
  const P = lmPx(lm, px.width, px.height);
  const gray = new Float32Array(px.width * px.height);
  const st = regionStats(px, gray, [hull(MALAR_REF_D.map((i) => P[i]!)), hull(MALAR_REF_E.map((i) => P[i]!))]);
  return st.rgb;
}
