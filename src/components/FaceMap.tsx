"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { canonicalEdges } from "@/lib/faceModel";
import { FACE_OVAL, ZONES, lmPx, pointInPoly, zonePolygons, type Pt } from "@/lib/faceMap";
import type { ZoneKey } from "@/lib/db";
import { useBlobUrl } from "./BlobImg";

const EDGES = canonicalEdges();
const MESH = "rgba(170, 226, 199, 0.55)";
const OVAL = "rgba(170, 226, 199, 0.9)";

// posição dos rótulos: ponto de apoio + deslocamento (fração da largura do rosto)
const LABEL: Record<ZoneKey, { at: number; dx: number; dy: number }> = {
  testa: { at: 151, dx: 0, dy: -0.02 },
  olhos: { at: 118, dx: -0.12, dy: 0.02 },
  macas: { at: 425, dx: 0.14, dy: -0.02 },
  nariz: { at: 4, dx: 0, dy: 0.1 },
  labios: { at: 291, dx: 0.18, dy: 0.02 },
  mandibula: { at: 149, dx: -0.1, dy: 0.05 },
};

interface Props {
  photo: Blob;
  landmarks: number[];
  aspect: number;
  selected: ZoneKey | null;
  onSelect: (z: ZoneKey | null) => void;
  marked?: Partial<Record<ZoneKey, boolean>>; // zonas com ponto de atenção
  className?: string;
}

export function FaceMap({ photo, landmarks, aspect, selected, onSelect, marked, className }: Props) {
  const url = useBlobUrl(photo);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // pontos em coordenadas normalizadas (0..1) para reaproveitar em qualquer tamanho
  const geo = useMemo(() => {
    const P = lmPx(landmarks, 1, 1);
    return { P, zones: zonePolygons(P) };
  }, [landmarks]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !size.w || !size.h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const { P, zones } = geo;
    const path = (poly: Pt[]) => {
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * size.w, y * size.h) : ctx.moveTo(x * size.w, y * size.h)));
      ctx.closePath();
    };
    ctx.lineJoin = "round";

    // zonas
    for (const z of ZONES) {
      const on = selected === z.key;
      const dim = selected && !on;
      for (const poly of zones[z.key]) {
        path(poly);
        ctx.globalAlpha = on ? 0.42 : dim ? 0.08 : 0.22;
        ctx.fillStyle = z.color;
        ctx.fill();
        ctx.globalAlpha = dim ? 0.35 : 1;
        ctx.lineWidth = on ? 2.4 : 1.4;
        ctx.strokeStyle = on ? "#ffffff" : z.color;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // malha fina por cima
    ctx.beginPath();
    for (let i = 0; i < EDGES.length; i += 2) {
      const a = P[EDGES[i]!]!,
        b = P[EDGES[i + 1]!]!;
      ctx.moveTo(a[0] * size.w, a[1] * size.h);
      ctx.lineTo(b[0] * size.w, b[1] * size.h);
    }
    ctx.lineWidth = size.w < 500 ? 0.5 : 0.7;
    ctx.strokeStyle = MESH;
    ctx.stroke();
    path(FACE_OVAL.map((i) => P[i]!));
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = OVAL;
    ctx.stroke();
  }, [geo, size, selected]);

  // posição dos rótulos (0..1), sem sair da foto e sem sobrepor uns aos outros
  const labels = useMemo(() => {
    const faceW = Math.abs(geo.P[454]![0] - geo.P[234]![0]);
    const W = size.w || 360,
      H = size.h || 450;
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const out = {} as Record<ZoneKey, { x: number; y: number }>;
    for (const z of ZONES) {
      const L = LABEL[z.key];
      const p = geo.P[L.at]!;
      const w = z.label.length * 6.4 + 34,
        h = 26;
      const x = Math.min(W - w / 2 - 6, Math.max(w / 2 + 6, (p[0] + L.dx * faceW) * W));
      let y = Math.min(H - h / 2 - 6, Math.max(h / 2 + 6, (p[1] + L.dy * faceW * aspect) * H));
      for (let tries = 0; tries < 8; tries++) {
        const hit = placed.find((r) => Math.abs(r.x - x) < (r.w + w) / 2 + 4 && Math.abs(r.y - y) < (r.h + h) / 2 + 3);
        if (!hit) break;
        y = hit.y + (y >= hit.y ? 1 : -1) * ((hit.h + h) / 2 + 4);
        y = Math.min(H - h / 2 - 6, Math.max(h / 2 + 6, y));
      }
      placed.push({ x, y, w, h });
      out[z.key] = { x: x / W, y: y / H };
    }
    return out;
  }, [geo, size, aspect]);

  const tap = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = wrap.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    // da menor para a maior: zonas pequenas ganham prioridade
    const order: ZoneKey[] = ["labios", "nariz", "olhos", "macas", "testa", "mandibula"];
    const hit = order.find((k) => geo.zones[k].some((p) => pointInPoly(x, y, p)));
    onSelect(hit && hit !== selected ? hit : null);
  };

  return (
    <div
      ref={wrap}
      className={`relative select-none overflow-hidden bg-ameixa-900 ${className ?? ""}`}
      style={{ aspectRatio: String(aspect) }}
      onClick={tap}
    >
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Foto de frente com o mapa facial" className="absolute inset-0 h-full w-full" draggable={false} />
      )}
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      {ZONES.map((z) => {
        const pos = labels[z.key];
        const left = pos.x;
        const top = pos.y;
        const on = selected === z.key;
        return (
          <button
            key={z.key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(on ? null : z.key);
            }}
            aria-pressed={on}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none shadow-macia transition-opacity sm:text-xs ${
              on ? "bg-ameixa text-white" : "bg-white/90 text-tinta"
            } ${selected && !on ? "opacity-60" : ""} ${marked?.[z.key] ? "ring-2 ring-ambar" : ""}`}
            style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: z.color }} aria-hidden />
            {z.label}
          </button>
        );
      })}
    </div>
  );
}
