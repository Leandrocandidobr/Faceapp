"use client";

// Detector facial rodando 100% no aparelho (WebAssembly).
// Os arquivos do modelo ficam em /public/mediapipe — nenhuma foto sai do navegador.

export interface LM {
  x: number;
  y: number;
  z: number;
}

type FaceMeshResults = { multiFaceLandmarks?: LM[][] };
interface FaceMeshInstance {
  setOptions(o: Record<string, unknown>): void;
  onResults(cb: (r: FaceMeshResults) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement }): Promise<void>;
  reset(): void;
  close(): Promise<void>;
}

declare global {
  interface Window {
    FaceMesh?: new (cfg: { locateFile: (f: string) => string }) => FaceMeshInstance;
  }
}

const BASE = (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/mediapipe/";
// Na prévia do Claude alguns arquivos binários são publicados com extensão .txt
const RENAME: Record<string, string> = process.env.NEXT_PUBLIC_PREVIEW
  ? { "face_mesh.binarypb": "face_mesh.binarypb.txt", "face_mesh_solution_packed_assets.data": "face_mesh_solution_packed_assets.data.txt" }
  : {};
const locate = (f: string) => BASE + (RENAME[f] ?? f);

let scriptPromise: Promise<void> | null = null;
function loadScript() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    if (window.FaceMesh) return resolve();
    const s = document.createElement("script");
    s.src = BASE + "face_mesh.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("Não foi possível carregar o motor facial."));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

let instance: FaceMeshInstance | null = null;
let ready: Promise<FaceMeshInstance> | null = null;
let last: FaceMeshResults | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function warmUpFaceMesh(): Promise<FaceMeshInstance> {
  if (ready) return ready;
  ready = (async () => {
    await loadScript();
    const fm = new window.FaceMesh!({ locateFile: locate });
    fm.setOptions({
      maxNumFaces: 1,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
      selfieMode: false,
    });
    fm.onResults((r) => {
      last = r;
    });
    await fm.initialize();
    instance = fm;
    return fm;
  })();
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

/** Detecta os 468 pontos do rosto. Retorna null quando não encontra rosto. */
export function detectFace(
  image: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  opts: { fresh?: boolean } = {},
): Promise<LM[] | null> {
  const run = async () => {
    const fm = await warmUpFaceMesh();
    if (opts.fresh) fm.reset();
    last = null;
    await fm.send({ image });
    const res = last as FaceMeshResults | null;
    const lm = res?.multiFaceLandmarks?.[0];
    return lm && lm.length >= 468 ? lm.slice(0, 468) : null;
  };
  // serializa chamadas: o detector é único e compartilhado
  const p = queue.then(run, run);
  queue = p.catch(() => null);
  return p;
}

export function isFaceMeshLoaded() {
  return !!instance;
}

export const flatten = (lm: LM[]) => {
  const out = new Array<number>(lm.length * 3);
  lm.forEach((p, i) => {
    out[i * 3] = p.x;
    out[i * 3 + 1] = p.y;
    out[i * 3 + 2] = p.z;
  });
  return out;
};

// ---------- Leitura de qualidade da captura ----------
export interface CaptureCheck {
  found: boolean;
  centered: boolean;
  distance: "perto" | "longe" | "ok";
  yaw: number; // -1..1 aproximado (positivo = nariz para a direita da imagem)
  lightOk: boolean;
  light: number;
}

export function assessFace(lm: LM[] | null, light: number): CaptureCheck {
  if (!lm) return { found: false, centered: false, distance: "ok", yaw: 0, lightOk: light > 60 && light < 215, light };
  const nose = lm[1]!;
  const top = lm[10]!;
  const chin = lm[152]!;
  const l = lm[234]!;
  const r = lm[454]!;
  const h = Math.abs(chin.y - top.y);
  const midX = (l.x + r.x) / 2;
  const halfW = Math.max(0.0001, Math.abs(r.x - l.x) / 2);
  const yaw = (nose.x - midX) / halfW;
  const cx = (top.x + chin.x) / 2;
  const cy = (top.y + chin.y) / 2;
  return {
    found: true,
    centered: Math.abs(cx - 0.5) < 0.14 && Math.abs(cy - 0.5) < 0.16,
    distance: h < 0.36 ? "longe" : h > 0.8 ? "perto" : "ok",
    yaw,
    lightOk: light > 60 && light < 215,
    light,
  };
}

const lumCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
export function measureLight(src: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement) {
  if (!lumCanvas) return 128;
  lumCanvas.width = 32;
  lumCanvas.height = 32;
  const ctx = lumCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return 128;
  try {
    ctx.drawImage(src, 0, 0, 32, 32);
    const d = ctx.getImageData(8, 6, 16, 20).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
    return s / (d.length / 4);
  } catch {
    return 128;
  }
}
