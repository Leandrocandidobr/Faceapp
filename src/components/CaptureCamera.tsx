"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImageUp, RefreshCw, SwitchCamera, X } from "lucide-react";
import { assessFace, detectFace, measureLight, warmUpFaceMesh, type CaptureCheck, type LM } from "@/lib/facemesh";
import type { PoseKey } from "@/lib/db";
import { Button } from "./ui";

const POSE_TXT: Record<PoseKey, { title: string; ask: string }> = {
  frente: { title: "Foto de frente", ask: "Olhar direto para a câmera, expressão neutra" },
  esquerda: { title: "Perfil esquerdo", ask: "Virar o rosto devagar para a esquerda" },
  direita: { title: "Perfil direito", ask: "Virar o rosto devagar para a direita" },
};

function poseOk(pose: PoseKey, yaw: number) {
  if (pose === "frente") return Math.abs(yaw) < 0.18;
  return Math.abs(yaw) > 0.32;
}

function guidance(pose: PoseKey, c: CaptureCheck | null): { text: string; ok: boolean } {
  if (!c) return { text: "Preparando a câmera…", ok: false };
  if (!c.found) return { text: "Posicione o rosto dentro do contorno", ok: false };
  if (c.distance === "longe") return { text: "Aproxime um pouco a câmera", ok: false };
  if (c.distance === "perto") return { text: "Afaste um pouco a câmera", ok: false };
  if (!c.centered) return { text: "Centralize o rosto no contorno", ok: false };
  if (!poseOk(pose, c.yaw)) return { text: pose === "frente" ? "Peça para olhar direto para a câmera" : "Peça para virar mais o rosto", ok: false };
  if (!c.lightOk) return { text: c.light < 60 ? "Precisa de mais luz no rosto" : "Luz forte demais, evite reflexos", ok: false };
  return { text: "Tudo certo, pode capturar", ok: true };
}

export function CaptureCamera({
  pose,
  onCapture,
  onClose,
}: {
  pose: PoseKey;
  onCapture: (b: Blob) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [err, setErr] = useState("");
  const [check, setCheck] = useState<CaptureCheck | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // abre a câmera
  useEffect(() => {
    let cancel = false;
    warmUpFaceMesh().catch(() => {});
    (async () => {
      try {
        setErr("");
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1440 }, height: { ideal: 1080 } },
        });
        if (cancel) return s.getTracks().forEach((t) => t.stop());
        streamRef.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
      } catch {
        setErr("Não foi possível abrir a câmera. Libere o acesso nas permissões do navegador ou envie uma foto da galeria.");
      }
    })();
    return () => {
      cancel = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  const mirrored = facing === "user";

  // leitura contínua do rosto
  useEffect(() => {
    if (shot) return;
    let alive = true;
    let timer = 0;
    const tick = async () => {
      const v = video.current;
      if (!alive || !v) return;
      if (v.readyState >= 2 && v.videoWidth) {
        let lm: LM[] | null = null;
        try {
          lm = await detectFace(v);
        } catch {}
        if (!alive) return;
        const light = measureLight(v);
        setCheck(assessFace(lm, light));
        draw(lm);
      }
      timer = window.setTimeout(tick, 140);
    };
    const draw = (lm: LM[] | null) => {
      const c = overlay.current;
      const v = video.current;
      if (!c || !v) return;
      const w = c.clientWidth,
        h = c.clientHeight;
      const dpr = Math.min(window.devicePixelRatio, 2);
      c.width = w * dpr;
      c.height = h * dpr;
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!lm) return;
      // object-cover: calcula como o vídeo foi recortado na tela
      const sc = Math.max(w / v.videoWidth, h / v.videoHeight);
      const dw = v.videoWidth * sc,
        dh = v.videoHeight * sc;
      const ox = (w - dw) / 2,
        oy = (h - dh) / 2;
      ctx.fillStyle = "rgba(235,199,206,0.85)";
      for (let i = 0; i < lm.length; i += 2) {
        const p = lm[i]!;
        const x = ox + (mirrored ? 1 - p.x : p.x) * dw;
        const y = oy + p.y * dh;
        ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
      }
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [shot, mirrored]);

  const g = guidance(pose, check);

  const capture = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    // a foto salva fica na orientação real (sem espelho)
    ctx.drawImage(v, 0, 0);
    c.toBlob((b) => b && setShot({ blob: b, url: URL.createObjectURL(b) }), "image/jpeg", 0.92);
  }, []);

  useEffect(() => {
    return () => {
      if (shot) URL.revokeObjectURL(shot.url);
    };
  }, [shot]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-ameixa-900 text-white" role="dialog" aria-modal aria-label={POSE_TXT[pose].title}>
      <div className="flex items-center justify-between px-4 pb-2 pt-[max(env(safe-area-inset-top),12px)]">
        <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-white/10" aria-label="Fechar câmera">
          <X size={22} />
        </button>
        <div className="text-center">
          <p className="font-semibold">{POSE_TXT[pose].title}</p>
          <p className="text-xs text-white/60">{POSE_TXT[pose].ask}</p>
        </div>
        <button
          onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
          className="grid h-11 w-11 place-items-center rounded-full bg-white/10"
          aria-label="Trocar câmera"
        >
          <SwitchCamera size={20} />
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-xl flex-1 overflow-hidden">
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="Foto capturada" className="absolute inset-0 h-full w-full object-contain" />
        ) : (
          <>
            <video
              ref={video}
              playsInline
              muted
              className="absolute inset-0 h-full w-full object-cover"
              style={{ transform: mirrored ? "scaleX(-1)" : undefined }}
            />
            <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />
            {/* contorno guia */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <defs>
                <mask id="furo">
                  <rect width="100" height="100" fill="white" />
                  <ellipse cx="50" cy="48" rx="30" ry="34" fill="black" />
                </mask>
              </defs>
              <rect width="100" height="100" fill="rgba(36,19,42,0.45)" mask="url(#furo)" />
              <ellipse
                cx="50"
                cy="48"
                rx="30"
                ry="34"
                fill="none"
                stroke={g.ok ? "#ebc7ce" : "rgba(255,255,255,0.55)"}
                strokeWidth={g.ok ? 0.9 : 0.5}
                strokeDasharray={g.ok ? undefined : "1.5 1.5"}
                vectorEffect="non-scaling-stroke"
                style={{ strokeWidth: g.ok ? 3 : 2 }}
              />
            </svg>
            {err && (
              <div className="absolute inset-0 grid place-items-center p-8 text-center">
                <div>
                  <p className="text-[15px] leading-relaxed text-white/85">{err}</p>
                  <Button variant="rose" className="mt-5" onClick={() => fileRef.current?.click()}>
                    <ImageUp size={18} /> Enviar da galeria
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-4">
        {shot ? (
          <div className="mx-auto flex max-w-md gap-3">
            <Button variant="secundario" size="lg" className="flex-1 !bg-white/10 !text-white !ring-white/20" onClick={() => setShot(null)}>
              <RefreshCw size={18} /> Tirar de novo
            </Button>
            <Button variant="rose" size="lg" className="flex-1" onClick={() => onCapture(shot.blob)}>
              <Check size={18} /> Usar foto
            </Button>
          </div>
        ) : (
          <>
            <p className={`mb-4 text-center text-[15px] font-medium ${g.ok ? "text-rose" : "text-white/80"}`} aria-live="polite">
              {err ? " " : g.text}
            </p>
            <div className="mx-auto flex max-w-md items-center justify-between">
              <button
                onClick={() => fileRef.current?.click()}
                className="grid h-12 w-12 place-items-center rounded-full bg-white/10"
                aria-label="Enviar foto da galeria"
              >
                <ImageUp size={20} />
              </button>
              <button
                onClick={capture}
                disabled={!!err}
                className={`grid h-20 w-20 place-items-center rounded-full ring-4 transition-colors ${g.ok ? "ring-rose" : "ring-white/40"} disabled:opacity-40`}
                aria-label="Capturar foto"
              >
                <span className={`h-16 w-16 rounded-full ${g.ok ? "bg-rose" : "bg-white"}`} />
              </button>
              <span className="w-12" />
            </div>
          </>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onCapture(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}
