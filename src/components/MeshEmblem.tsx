"use client";

import { useEffect, useRef } from "react";
import { CANON_VERTS, canonicalEdges, N } from "@/lib/faceModel";

const EDGES = canonicalEdges();

/** Rosto em malha que se desenha de cima para baixo e balança devagar. */
export function MeshEmblem({ className = "", sway = true }: { className?: string; sway?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const proj = new Float32Array(N * 3);
    let raf = 0;
    const t0 = performance.now();
    // limites verticais do modelo para a animação de entrada
    let minY = Infinity,
      maxY = -Infinity;
    for (let i = 0; i < N; i++) {
      const y = CANON_VERTS[i * 3 + 1]!;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.clientWidth,
        h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const t = (now - t0) / 1000;
      const reveal = reduce ? 1 : Math.min(1, t / 1.6);
      const ay = sway && !reduce ? Math.sin(t * 0.45) * 0.55 - 0.18 : -0.32;
      const ax = sway && !reduce ? Math.sin(t * 0.31) * 0.08 + 0.06 : 0.06;
      const cy = Math.cos(ay),
        sy = Math.sin(ay),
        cx = Math.cos(ax),
        sx = Math.sin(ax);
      const scale = Math.min(w, h) / 19.5;
      const ox = w / 2,
        oy = h / 2 + ((maxY + minY) / 2) * scale;
      for (let i = 0; i < N; i++) {
        const x = CANON_VERTS[i * 3]!,
          y = CANON_VERTS[i * 3 + 1]!,
          z = CANON_VERTS[i * 3 + 2]!;
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const y2 = y * cx - z1 * sx;
        const z2 = y * sx + z1 * cx;
        const persp = 34 / (34 - z2);
        proj[i * 3] = ox + x1 * scale * persp;
        proj[i * 3 + 1] = oy - y2 * scale * persp;
        proj[i * 3 + 2] = z2;
      }
      const cut = maxY - (maxY - minY) * reveal;
      ctx.lineWidth = 0.7;
      for (let e = 0; e < EDGES.length; e += 2) {
        const a = EDGES[e]!,
          b = EDGES[e + 1]!;
        if (CANON_VERTS[a * 3 + 1]! < cut && CANON_VERTS[b * 3 + 1]! < cut) continue;
        const z = (proj[a * 3 + 2]! + proj[b * 3 + 2]!) / 2;
        const alpha = Math.max(0.06, Math.min(0.75, (z + 6) / 16));
        ctx.strokeStyle = `rgba(235,199,206,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(proj[a * 3]!, proj[a * 3 + 1]!);
        ctx.lineTo(proj[b * 3]!, proj[b * 3 + 1]!);
        ctx.stroke();
      }
      // linha de varredura durante a entrada
      if (reveal < 1) {
        const yLine = oy - cut * scale;
        const g = ctx.createLinearGradient(0, yLine - 18, 0, yLine + 2);
        g.addColorStop(0, "rgba(235,199,206,0)");
        g.addColorStop(1, "rgba(235,199,206,0.55)");
        ctx.fillStyle = g;
        ctx.fillRect(0, yLine - 18, w, 20);
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) raf = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [sway]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
