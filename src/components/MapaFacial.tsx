"use client";

import { useState } from "react";
import { Check, Info, RotateCcw, ScanFace, X } from "lucide-react";
import { ZONES, type AttentionFinding, type MapQuality } from "@/lib/faceMap";
import type { AttentionPoint, ZoneKey } from "@/lib/db";
import { FaceMap } from "./FaceMap";
import { Button } from "./ui";

export type Review = Partial<Record<ZoneKey, "confirmado" | "dispensado">>;

export const AVISO_MAPA = "Marcações visuais indicativas a partir da foto. Não substituem avaliação profissional.";

/** Converte a revisão do profissional nos pontos que vão para a ficha. */
export function pointsFromReview(findings: AttentionFinding[] | null, review: Review, prev?: AttentionPoint[]): AttentionPoint[] {
  const now = new Date().toISOString();
  const out: AttentionPoint[] = [];
  for (const z of ZONES) {
    if (review[z.key] !== "confirmado") continue;
    const f = findings?.find((x) => x.zone === z.key);
    const old = prev?.find((p) => p.zone === z.key);
    if (!f && old) {
      out.push(old);
      continue;
    }
    const sugerido = f?.nivel === "observar";
    out.push({
      zone: z.key,
      label: z.label,
      texto: sugerido ? f!.texto : "Marcado pelo profissional para conversar.",
      sugestao: f?.sugestao ?? (z.sliders.length ? `Considerar conversar sobre ${z.label.toLowerCase()}.` : undefined),
      origem: sugerido ? "sugerido" : "manual",
      revisadoEm: old?.revisadoEm ?? now,
    });
  }
  return out;
}

const NIVEL: Record<AttentionFinding["nivel"], { txt: string; cls: string }> = {
  observar: { txt: "Observar", cls: "bg-ambar-100 text-ambar" },
  sem_destaque: { txt: "Sem destaque", cls: "bg-salvia-100 text-salvia" },
  nao_avaliado: { txt: "Não avaliado", cls: "bg-nevoa text-suave" },
};

export function MapaFacial({
  photo,
  landmarks,
  aspect,
  quality,
  findings,
  review,
  setReview,
  onNext,
  onRetake,
}: {
  photo: Blob;
  landmarks: number[];
  aspect: number;
  quality: MapQuality | null;
  findings: AttentionFinding[] | null;
  review: Review;
  setReview: (f: (r: Review) => Review) => void;
  onNext: () => void;
  onRetake: () => void;
}) {
  const [sel, setSel] = useState<ZoneKey | null>(null);
  const marked: Partial<Record<ZoneKey, boolean>> = {};
  for (const z of ZONES) marked[z.key] = review[z.key] === "confirmado";
  const pendentes = (findings ?? []).filter((f) => f.nivel === "observar" && !review[f.zone]).length;

  const choose = (z: ZoneKey | null) => {
    setSel(z);
    if (!z) return;
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`ponto-${z}`)?.scrollIntoView({ block: "nearest", behavior: calmo ? "auto" : "smooth" });
  };

  return (
    <section className="entra">
      <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa">Mapa facial</h1>
      <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-suave">
        A malha mostra os 468 pontos lidos na foto. Toque numa área para ver o ponto de atenção.
      </p>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="mx-auto w-full max-w-[560px] lg:sticky lg:top-4">
          <FaceMap
            photo={photo}
            landmarks={landmarks}
            aspect={aspect}
            selected={sel}
            onSelect={choose}
            marked={marked}
            className="rounded-[28px] shadow-palco"
          />
          <p className="mt-3 flex gap-2 text-[13px] leading-relaxed text-suave">
            <Info size={16} className="mt-0.5 shrink-0 text-malva" />
            {AVISO_MAPA}
          </p>
        </div>

        <div>
          {!quality || !findings ? (
            quality && !quality.ok ? null : <p className="rounded-2xl bg-white p-4 text-sm text-suave ring-1 ring-linha">Lendo a foto…</p>
          ) : null}

          {quality && !quality.ok && (
            <div className="rounded-[22px] bg-white p-5 ring-1 ring-linha" role="alert">
              <h2 className="font-bold text-ameixa">Precisamos de outra foto</h2>
              <p className="mt-1 text-[15px] leading-relaxed text-suave">
                {quality.reason} Para ver os pontos de atenção, fotografe de frente, olhando para a câmera, com luz uniforme.
              </p>
              <Button variant="secundario" className="mt-4" onClick={onRetake}>
                <RotateCcw size={17} /> Refazer foto de frente
              </Button>
            </div>
          )}

          {quality?.ok && findings && (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-ameixa">Pontos de atenção</h2>
                <span className="text-sm text-suave">{pendentes ? `${pendentes} para revisar` : "Revisado"}</span>
              </div>
              <ul className="mt-3 space-y-3">
                {ZONES.map((z) => {
                  const f = findings.find((x) => x.zone === z.key);
                  if (!f) return null;
                  const st = review[z.key];
                  const on = sel === z.key;
                  const n = NIVEL[f.nivel];
                  return (
                    <li key={z.key} id={`ponto-${z.key}`}>
                      <div
                        className={`rounded-[22px] bg-white p-4 ring-1 transition-shadow ${
                          on ? "ring-2 ring-ameixa" : st === "confirmado" ? "ring-ambar" : "ring-linha"
                        } ${st === "dispensado" ? "opacity-70" : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => setSel(on ? null : z.key)}
                          aria-pressed={on}
                          className="flex w-full items-start gap-3 rounded-xl text-left"
                        >
                          <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: z.color }} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-tinta">{z.label}</span>
                              <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${n.cls}`}>{n.txt}</span>
                            </span>
                            <span className="mt-1 block text-sm leading-relaxed text-suave">{f.texto}</span>
                            {f.sugestao && st !== "dispensado" && (
                              <span className="mt-1 block text-sm leading-relaxed text-tinta/80">{f.sugestao}</span>
                            )}
                          </span>
                        </button>
                        <div className="mt-3 flex flex-wrap items-center gap-2 pl-6">
                          {st === "confirmado" ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ambar">
                                <Check size={16} /> Revisado pelo profissional
                              </span>
                              <button
                                type="button"
                                className="ml-auto rounded-full px-3 py-1.5 text-sm font-semibold text-malva hover:bg-nevoa hover:text-ameixa"
                                onClick={() => setReview((r) => ({ ...r, [z.key]: undefined }))}
                              >
                                Desfazer
                              </button>
                            </>
                          ) : st === "dispensado" ? (
                            <>
                              <span className="text-sm text-suave">Dispensado pelo profissional</span>
                              <button
                                type="button"
                                className="ml-auto rounded-full px-3 py-1.5 text-sm font-semibold text-malva hover:bg-nevoa hover:text-ameixa"
                                onClick={() => setReview((r) => ({ ...r, [z.key]: undefined }))}
                              >
                                Desfazer
                              </button>
                            </>
                          ) : f.nivel === "observar" ? (
                            <>
                              <Button size="sm" onClick={() => setReview((r) => ({ ...r, [z.key]: "confirmado" }))}>
                                <Check size={16} /> Confirmar ponto
                              </Button>
                              <Button size="sm" variant="fantasma" onClick={() => setReview((r) => ({ ...r, [z.key]: "dispensado" }))}>
                                <X size={16} /> Dispensar
                              </Button>
                            </>
                          ) : (
                            <Button size="sm" variant="secundario" onClick={() => setReview((r) => ({ ...r, [z.key]: "confirmado" }))}>
                              Marcar como ponto
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-[13px] leading-relaxed text-suave">
                Os pontos confirmados vão para a ficha junto com a análise. Nenhum ponto é nota, medida ou indicação de dose.
              </p>
            </>
          )}

          <div className="sticky bottom-0 z-10 -mx-5 mt-6 bg-gradient-to-t from-porcelana via-porcelana to-transparent px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-4 lg:static lg:mx-0 lg:bg-none lg:p-0">
            <Button size="lg" className="w-full" onClick={onNext}>
              <ScanFace size={20} /> Ver rosto 3D
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
