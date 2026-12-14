"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Camera,
  Check,
  ChevronLeft,
  ImageUp,
  RotateCcw,
  ScanFace,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { db, type Analysis, type PoseKey, type RegionKey } from "@/lib/db";
import { assessFace, detectFace, flatten, measureLight, warmUpFaceMesh, type LM } from "@/lib/facemesh";
import { analyzeFace, assessForMap, type AttentionFinding, type MapQuality } from "@/lib/faceMap";
import { REGIONS } from "@/lib/faceModel";
import { loadImage, normalizePhoto } from "@/lib/photo";
import { uid } from "@/lib/format";
import { FaceStage, type FaceStageHandle, type StageMode, type StageView } from "@/components/FaceStage";
import { CaptureCamera } from "@/components/CaptureCamera";
import { MapaFacial, pointsFromReview, type Review } from "@/components/MapaFacial";
import { BlobImg, CompareSlider, useBlobUrl } from "@/components/BlobImg";
import { Avatar, Button, LinkButton, Segmented, Sheet, Textarea } from "@/components/ui";

type Step = "paciente" | "autorizacao" | "fotos" | "processando" | "mapa" | "estudio" | "salvo";
const POSES: { key: PoseKey; label: string; opcional?: boolean }[] = [
  { key: "frente", label: "Frente" },
  { key: "esquerda", label: "Perfil esquerdo", opcional: true },
  { key: "direita", label: "Perfil direito", opcional: true },
];
const ETAPAS: Step[] = ["paciente", "autorizacao", "fotos", "mapa", "estudio"];

export default function Analise() {
  const sp = useSearchParams();
  const router = useRouter();
  const verId = sp.get("ver");
  const [patientId, setPatientId] = useState<string | null>(sp.get("paciente"));
  const [step, setStep] = useState<Step>(verId ? "processando" : sp.get("paciente") ? "autorizacao" : "paciente");
  const [photos, setPhotos] = useState<Partial<Record<PoseKey, Blob>>>({});
  const [cam, setCam] = useState<PoseKey | null>(null);
  const [lm, setLm] = useState<number[] | null>(null);
  const [aspect, setAspect] = useState(1);
  const [sim, setSim] = useState<Partial<Record<RegionKey, number>>>({});
  const [existing, setExisting] = useState<Analysis | null>(null);
  const [saved, setSaved] = useState<Analysis | null>(null);
  const [erro, setErro] = useState("");
  const [quality, setQuality] = useState<MapQuality | null>(null);
  const [findings, setFindings] = useState<AttentionFinding[] | null>(null);
  const [review, setReview] = useState<Review>({});
  const patient = useLiveQuery(() => (patientId ? db.patients.get(patientId) : undefined), [patientId]);

  // carrega o motor facial cedo, enquanto a pessoa preenche as etapas
  useEffect(() => {
    warmUpFaceMesh().catch(() => {});
  }, []);

  // abrir análise salva
  useEffect(() => {
    if (!verId) return;
    db.analyses.get(verId).then((a) => {
      if (!a) {
        setErro("Análise não encontrada.");
        setStep("paciente");
        return;
      }
      setExisting(a);
      setPatientId(a.patientId);
      setPhotos(a.photos);
      setSim(a.sim ?? {});
      const r: Review = {};
      a.points?.forEach((p) => (r[p.zone] = "confirmado"));
      setReview(r);
      if (a.landmarks && a.imageAspect) {
        setLm(a.landmarks);
        setAspect(a.imageAspect);
        setStep("estudio");
      } else setStep("processando");
    });
  }, [verId]);

  // cada etapa começa no topo da tela
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  // pula autorização se já registrada
  useEffect(() => {
    if (step === "autorizacao" && patient?.consentAt) setStep("fotos");
  }, [step, patient]);

  // leitura do rosto
  useEffect(() => {
    if (step !== "processando" || !photos.frente) return;
    if (verId && !existing) return;
    let alive = true;
    (async () => {
      const t0 = performance.now();
      try {
        const img = await loadImage(photos.frente!);
        const r = await detectFace(img, { fresh: true });
        URL.revokeObjectURL(img.dataset.url!);
        const wait = Math.max(0, 1500 - (performance.now() - t0));
        await new Promise((res) => setTimeout(res, wait));
        if (!alive) return;
        if (!r) {
          setErro("Não encontramos um rosto nítido na foto de frente. Tire outra com o rosto inteiro no contorno e boa luz.");
          setStep("fotos");
          return;
        }
        setAspect(img.naturalWidth / img.naturalHeight);
        setLm(flatten(r));
        setQuality(null);
        setFindings(null);
        setReview({});
        setStep("mapa");
      } catch {
        if (!alive) return;
        setErro("O motor facial não carregou neste navegador. Atualize a página e tente de novo.");
        setStep("fotos");
      }
    })();
    return () => {
      alive = false;
    };
  }, [step, photos.frente, verId, existing]);

  // pontos de atenção: calculados no aparelho a partir dos pontos e dos pixels da foto
  useEffect(() => {
    if (step !== "mapa" || !lm || !photos.frente || quality) return;
    let alive = true;
    (async () => {
      const img = await loadImage(photos.frente!);
      const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)),
        h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(img.dataset.url!);
      const light = measureLight(c);
      const pts: LM[] = [];
      for (let i = 0; i < 468; i++) pts.push({ x: lm[i * 3]!, y: lm[i * 3 + 1]!, z: lm[i * 3 + 2]! });
      const chk = assessFace(pts, light);
      // tamanho do rosto avaliado na escala original da foto
      const q = assessForMap(lm, img.naturalWidth, img.naturalHeight, light, chk.lightOk);
      const f = q.ok ? analyzeFace(lm, ctx.getImageData(0, 0, w, h), q).findings : null;
      if (!alive) return;
      setFindings(f);
      setQuality(q);
    })().catch(() => {
      if (alive) setQuality({ ok: false, symmetryOk: false, yawDeg: 0, rollDeg: 0, pitch: 0, reason: "Não foi possível ler os pixels da foto." });
    });
    return () => {
      alive = false;
    };
  }, [step, lm, photos.frente, quality]);

  const sair = () => router.push(patientId ? `/pacientes/ficha/?id=${patientId}` : "/");

  if (step === "estudio" && lm && photos.frente && patient) {
    return (
      <Estudio
        patientName={patient.name}
        photos={photos}
        landmarks={lm}
        aspect={aspect}
        sim={sim}
        setSim={setSim}
        onClose={sair}
        onRetake={() => {
          setLm(null);
          setStep("fotos");
        }}
        onOpenMap={() => setStep("mapa")}
        pontos={pointsFromReview(findings, review, existing?.points).length}
        onSave={async (snap, notes) => {
          const now = new Date().toISOString();
          const rec: Analysis = {
            id: existing?.id ?? uid(),
            patientId: patient.id,
            createdAt: existing?.createdAt ?? now,
            photos,
            landmarks: lm,
            imageAspect: aspect,
            sim,
            snapshotBefore: snap.antes ?? undefined,
            snapshotAfter: snap.depois ?? undefined,
            notes: notes || existing?.notes,
            points: pointsFromReview(findings, review, existing?.points),
            pointsReviewed: !!findings || !!existing?.pointsReviewed,
          };
          await db.analyses.put(rec);
          setSaved(rec);
          setStep("salvo");
        }}
        initialNotes={existing?.notes ?? ""}
      />
    );
  }

  return (
    <div className={`mx-auto min-h-dvh px-5 pt-safe ${step === "mapa" ? "max-w-6xl pb-0" : "max-w-3xl pb-16"}`}>
      <header className="flex items-center gap-3 py-4">
        <button onClick={sair} className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-ameixa hover:bg-nevoa" aria-label="Sair da análise">
          <X size={22} />
        </button>
        <div className="flex-1">
          <p className="text-sm text-suave">{patient ? patient.name : "Nova análise"}</p>
        </div>
        {step !== "salvo" && step !== "processando" && <Progresso step={step} />}
      </header>

      {step === "paciente" && (
        <EscolherPaciente
          onPick={(id) => {
            setPatientId(id);
            setStep("autorizacao");
          }}
        />
      )}

      {step === "autorizacao" && patient && !patient.consentAt && (
        <section className="entra">
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa">Autorização de imagem</h1>
          <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-suave">
            Antes das fotos, explique como as imagens serão usadas e registre o consentimento de {patient.name.split(" ")[0]}.
          </p>
          <ul className="mt-6 space-y-3 rounded-[24px] bg-white p-5 text-[15px] leading-relaxed ring-1 ring-linha">
            {[
              "As fotos ficam na ficha da clínica e servem para análise, simulação ilustrativa e acompanhamento.",
              "A simulação é uma ilustração para apoiar a conversa. Não é previsão de resultado.",
              "O paciente pode pedir a exclusão das imagens a qualquer momento.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <Check size={18} className="mt-1 shrink-0 text-salvia" />
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              size="lg"
              onClick={async () => {
                await db.patients.update(patient.id, { consentAt: new Date().toISOString() });
                setStep("fotos");
              }}
            >
              <ShieldCheck size={18} /> Paciente autorizou
            </Button>
            <Button size="lg" variant="fantasma" onClick={sair}>
              Não autorizou
            </Button>
          </div>
        </section>
      )}

      {step === "fotos" && (
        <section className="entra">
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa">Fotos guiadas</h1>
          <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-suave">
            A foto de frente gera o rosto 3D. Os perfis ficam na ficha para comparar nos retornos. Use sempre a mesma luz e distância.
          </p>
          {erro && (
            <p className="mt-4 rounded-2xl bg-[#fbeff1] p-4 text-sm text-[#a2384b]" role="alert">
              {erro}
            </p>
          )}
          <div className="mt-6 grid grid-cols-3 gap-3">
            {POSES.map((p) => (
              <FotoSlot
                key={p.key}
                label={p.label}
                opcional={p.opcional}
                blob={photos[p.key]}
                onCamera={() => setCam(p.key)}
                onFile={async (f) => {
                  const b = await normalizePhoto(f);
                  setPhotos((v) => ({ ...v, [p.key]: b }));
                  setErro("");
                }}
              />
            ))}
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button size="lg" disabled={!photos.frente} onClick={() => setStep("processando")}>
              <ScanFace size={20} /> Gerar rosto 3D
            </Button>
            {!photos.frente && (
              <button
                className="text-sm font-semibold text-malva underline-offset-4 hover:text-ameixa hover:underline"
                onClick={async () => {
                  const b = await (await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demo/exemplo.jpg`)).blob();
                  setPhotos((v) => ({ ...v, frente: b }));
                  setErro("");
                }}
              >
                Usar foto de exemplo (imagem sintética)
              </button>
            )}
          </div>
        </section>
      )}

      {step === "processando" && <Processando foto={photos.frente} />}

      {step === "mapa" && lm && photos.frente && (
        <MapaFacial
          photo={photos.frente}
          landmarks={lm}
          aspect={aspect}
          quality={quality}
          findings={findings}
          review={review}
          setReview={setReview}
          onNext={() => setStep("estudio")}
          onRetake={() => {
            setLm(null);
            setErro("");
            setStep("fotos");
          }}
        />
      )}

      {step === "salvo" && saved && patient && <Salvo a={saved} nome={patient.name} />}

      {cam && (
        <CaptureCamera
          pose={cam}
          onClose={() => setCam(null)}
          onCapture={async (b) => {
            const n = await normalizePhoto(b);
            setPhotos((v) => ({ ...v, [cam]: n }));
            setCam(null);
            setErro("");
          }}
        />
      )}
    </div>
  );
}

function Progresso({ step }: { step: Step }) {
  const i = Math.max(0, ETAPAS.indexOf(step));
  return (
    <div className="flex items-center gap-1.5" aria-label={`Etapa ${i + 1} de ${ETAPAS.length}`}>
      {ETAPAS.map((s, k) => (
        <span key={s} className={`h-1.5 rounded-full transition-all ${k <= i ? "w-6 bg-ameixa" : "w-3 bg-linha"}`} />
      ))}
    </div>
  );
}

function EscolherPaciente({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const patients = useLiveQuery(() => db.patients.orderBy("name").toArray(), []);
  const lista = useMemo(() => {
    const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    return (patients ?? []).filter((p) => norm(p.name).includes(norm(q)));
  }, [patients, q]);
  return (
    <section className="entra">
      <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa">Quem será atendido?</h1>
      <div className="relative mt-5">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-malva" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar paciente"
          className="h-12 w-full rounded-full bg-white pl-11 pr-4 ring-1 ring-linha focus:outline-none focus:ring-2 focus:ring-malva"
          aria-label="Buscar paciente"
        />
      </div>
      <Link
        href="/pacientes/novo/?voltar=analise"
        className="mt-4 flex items-center gap-3 rounded-[20px] border border-dashed border-malva-300 p-4 font-semibold text-ameixa hover:bg-white"
      >
        <span className="grid h-11 w-11 place-items-center rounded-full bg-rose-100">
          <UserPlus size={20} />
        </span>
        Cadastrar novo paciente
      </Link>
      <ul className="mt-4 divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
        {lista.map((p) => (
          <li key={p.id}>
            <button onClick={() => onPick(p.id)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-porcelana">
              <Avatar name={p.name} />
              <span className="flex-1 font-semibold text-tinta">{p.name}</span>
              {p.consentAt && <ShieldCheck size={18} className="text-salvia" aria-label="Autorização registrada" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FotoSlot({
  label,
  opcional,
  blob,
  onCamera,
  onFile,
}: {
  label: string;
  opcional?: boolean;
  blob?: Blob;
  onCamera: () => void;
  onFile: (f: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <button
        onClick={onCamera}
        className={`relative grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-[20px] ${
          blob ? "ring-2 ring-ameixa" : "border border-dashed border-malva-300 bg-white hover:bg-rose-100/50"
        }`}
        aria-label={blob ? `Refazer ${label}` : `Fotografar ${label}`}
      >
        {blob ? (
          <>
            <BlobImg blob={blob} alt={label} className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-ameixa text-white">
              <Check size={16} />
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 text-malva">
            <Camera size={26} />
            <span className="text-xs font-medium">Fotografar</span>
          </span>
        )}
      </button>
      <div className="mt-2 flex items-start justify-between gap-1">
        <span>
          <span className="block text-sm font-semibold text-tinta">{label}</span>
          {opcional && <span className="block text-xs text-suave">opcional</span>}
        </span>
        <button onClick={() => ref.current?.click()} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-malva hover:bg-nevoa" aria-label={`Enviar ${label} da galeria`}>
          <ImageUp size={17} />
        </button>
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Processando({ foto }: { foto?: Blob }) {
  const url = useBlobUrl(foto);
  return (
    <section className="entra flex flex-col items-center pt-6 text-center">
      <div className="palco relative aspect-[3/4] w-full max-w-xs overflow-hidden rounded-[28px] shadow-palco">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Foto de frente" className="absolute inset-0 h-full w-full object-cover opacity-80" />
        )}
        <div className="varredura absolute inset-x-0 top-0 h-[9%] bg-gradient-to-b from-transparent to-rose/70" />
      </div>
      <h1 className="mt-8 text-xl font-bold text-ameixa">Lendo os pontos do rosto</h1>
      <p className="mt-1 max-w-xs text-[15px] text-suave">468 pontos viram uma malha 3D. Tudo acontece neste aparelho.</p>
    </section>
  );
}

function Salvo({ a, nome }: { a: Analysis; nome: string }) {
  const temSim = Object.values(a.sim).some((v) => (v ?? 0) > 0);
  return (
    <section className="entra">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-salvia-100 text-salvia">
          <Check size={22} />
        </span>
        <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-ameixa">Análise salva na ficha de {nome.split(" ")[0]}</h1>
      </div>
      <div className="grid gap-6 sm:grid-cols-[minmax(0,320px)_1fr]">
        {temSim ? (
          <CompareSlider before={a.snapshotBefore} after={a.snapshotAfter} labelBefore="Antes" labelAfter="Simulação" className="aspect-[4/5] w-full rounded-[24px]" />
        ) : (
          <BlobImg blob={a.snapshotBefore ?? a.photos.frente} alt="Rosto" className="aspect-[4/5] w-full rounded-[24px] object-cover" />
        )}
        <div className="flex flex-col gap-3">
          <LinkButton href={`/propostas/editar/?paciente=${a.patientId}&analise=${a.id}`} size="lg">
            Montar proposta
          </LinkButton>
          <LinkButton href={`/agenda/?novo=1&paciente=${a.patientId}`} size="lg" variant="secundario">
            Agendar retorno
          </LinkButton>
          <LinkButton href={`/pacientes/ficha/?id=${a.patientId}`} size="lg" variant="fantasma">
            Abrir ficha
          </LinkButton>
          <p className="mt-2 text-sm leading-relaxed text-suave">
            A imagem de simulação é ilustrativa. Use para apoiar a conversa, sem prometer resultado.
          </p>
        </div>
      </div>
    </section>
  );
}

// ---------------- Estúdio 3D ----------------
function Estudio({
  patientName,
  photos,
  landmarks,
  aspect,
  sim,
  setSim,
  onClose,
  onRetake,
  onOpenMap,
  pontos,
  onSave,
  initialNotes,
}: {
  patientName: string;
  photos: Partial<Record<PoseKey, Blob>>;
  landmarks: number[];
  aspect: number;
  sim: Partial<Record<RegionKey, number>>;
  setSim: (f: (s: Partial<Record<RegionKey, number>>) => Partial<Record<RegionKey, number>>) => void;
  onClose: () => void;
  onRetake: () => void;
  onOpenMap: () => void;
  pontos: number;
  onSave: (snap: { antes: Blob | null; depois: Blob | null }, notes: string) => Promise<void>;
  initialNotes: string;
}) {
  const stage = useRef<FaceStageHandle>(null);
  const [mode, setMode] = useState<StageMode>("foto");
  const [view, setView] = useState<StageView>("dividir");
  const [blink, setBlink] = useState(false);
  const [cabeca, setCabeca] = useState(true);
  const [salvar, setSalvar] = useState(false);
  const [notes, setNotes] = useState(initialNotes);
  const [salvando, setSalvando] = useState(false);
  const algum = Object.values(sim).some((v) => (v ?? 0) > 0);

  return (
    <div className="flex min-h-dvh flex-col bg-porcelana lg:h-dvh lg:flex-row">
      <div className="palco relative h-[60dvh] shrink-0 lg:h-full lg:flex-1">
        <FaceStage
          ref={stage}
          landmarks={landmarks}
          aspect={aspect}
          photo={photos.frente!}
          sim={sim}
          mode={mode}
          view={view}
          blink={blink}
          head={cabeca}
          className="absolute inset-0"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-3 bg-gradient-to-b from-ameixa-900/70 to-transparent px-4 pb-8 pt-[max(env(safe-area-inset-top),14px)] text-white">
          <button onClick={onClose} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-white/10 backdrop-blur" aria-label="Fechar">
            <ChevronLeft size={22} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{patientName}</p>
            <p className="truncate text-xs text-white/70">{cabeca ? "Cabeça aproximada a partir de uma foto" : "Rosto 3D aproximado"}</p>
          </div>
          <Button variant="rose" size="sm" className="pointer-events-auto" onClick={() => setSalvar(true)}>
            Salvar
          </Button>
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-[max(calc(env(safe-area-inset-top)+62px),70px)] z-20 flex justify-center px-4">
          <div className="pointer-events-auto">
            <Segmented<StageView>
              dark
              compact
              label="Comparação"
              value={blink ? "simulacao" : view}
              onChange={(v) => {
                setView(v);
                setBlink(false);
              }}
              options={[
                { value: "antes", label: "Antes" },
                { value: "simulacao", label: "Simulação" },
                { value: "dividir", label: "Dividir" },
              ]}
            />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 p-3 sm:p-4">
          <div className="pointer-events-auto min-w-0">
            <Segmented<StageMode>
              dark
              compact
              label="Visualização"
              value={mode}
              onChange={setMode}
              options={[
                { value: "foto", label: "Foto" },
                { value: "malha", label: "Malha" },
                { value: "pontos", label: "Pontos" },
                { value: "visao3d", label: "Visão 3D" },
              ]}
            />
          </div>
          <button
            onClick={() => stage.current?.resetView()}
            className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20"
            aria-label="Voltar para a vista de frente"
            title="Vista de frente"
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>

      <aside className="flex-1 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-5 lg:w-[400px] lg:flex-none lg:border-l lg:border-linha lg:pt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-ameixa">Simulação ilustrativa</h2>
          {algum && (
            <button onClick={() => setSim(() => ({}))} className="text-sm font-semibold text-malva hover:text-ameixa">
              Zerar
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-suave">Arraste para girar o rosto. Ajuste as regiões conversadas com o paciente.</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Toggle
            on={blink}
            onClick={() => {
              setBlink((v) => !v);
              if (view === "dividir") setView("simulacao");
            }}
          >
            Piscar antes/depois
          </Toggle>
          <Toggle on={cabeca} onClick={() => setCabeca((v) => !v)}>
            Cabeça aproximada
          </Toggle>
        </div>
        {cabeca && (
          <p className="mt-2 text-xs leading-relaxed text-suave">
            Crânio, laterais e pescoço são uma forma genérica estimada a partir de uma foto de frente. Gire até o perfil para ver.
          </p>
        )}

        <button
          onClick={onOpenMap}
          className="mt-4 flex w-full items-center gap-3 rounded-[18px] bg-white p-3.5 text-left ring-1 ring-linha hover:ring-malva-300"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-salvia-100 text-salvia">
            <ScanFace size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-tinta">Ver mapa facial</span>
            <span className="block text-sm text-suave">
              {pontos ? `${pontos} ${pontos === 1 ? "ponto confirmado" : "pontos confirmados"}` : "Pontos de atenção por região"}
            </span>
          </span>
          <ChevronLeft size={18} className="rotate-180 text-malva" />
        </button>

        <ul className="mt-5 space-y-4">
          {REGIONS.map((r) => {
            const v = sim[r.key] ?? 0;
            return (
              <li key={r.key}>
                <div className="flex items-baseline justify-between">
                  <label htmlFor={`r-${r.key}`} className="font-semibold text-tinta">
                    {r.label}
                  </label>
                  <span className="tabular text-sm font-semibold text-malva">{v}%</span>
                </div>
                <p className="text-xs text-suave">{r.hint}</p>
                <input
                  id={`r-${r.key}`}
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={v}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setSim((s) => ({ ...s, [r.key]: n }));
                  }}
                  className="faixa"
                  style={{ ["--p" as string]: `${v}%` }}
                />
              </li>
            );
          })}
        </ul>

        <p className="mt-5 flex gap-2 rounded-2xl bg-nevoa p-3.5 text-[13px] leading-relaxed text-suave">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-malva" />
          Ilustração para apoiar a conversa. Não é previsão de resultado nem indicação de procedimento.
        </p>

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-tinta">Fotos desta consulta</h3>
            <button onClick={onRetake} className="text-sm font-semibold text-malva hover:text-ameixa">
              Refazer fotos
            </button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {POSES.map((p) => (
              <div key={p.key} className="overflow-hidden rounded-2xl bg-nevoa">
                {photos[p.key] ? (
                  <BlobImg blob={photos[p.key]} alt={p.label} className="aspect-[3/4] w-full object-cover" />
                ) : (
                  <div className="grid aspect-[3/4] place-items-center px-2 text-center text-xs text-suave">{p.label}: sem foto</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>

      <Sheet open={salvar} onClose={() => setSalvar(false)} title="Salvar na ficha">
        <p className="mb-4 text-[15px] text-suave">
          Vamos guardar as fotos, o rosto 3D e as imagens de antes e simulação na ficha de {patientName.split(" ")[0]}.
        </p>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Anotações da consulta</span>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="O que foi conversado, prioridades do paciente…" />
        </label>
        <Button
          size="lg"
          className="mt-5 w-full"
          disabled={salvando}
          onClick={async () => {
            setSalvando(true);
            setBlink(false);
            await new Promise((r) => setTimeout(r, 60));
            const antes = (await stage.current?.snapshot("antes")) ?? null;
            const depois = (await stage.current?.snapshot("depois")) ?? null;
            await onSave({ antes, depois }, notes.trim());
          }}
        >
          {salvando ? "Salvando…" : "Salvar análise"}
        </Button>
      </Sheet>
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors ${
        on ? "bg-ameixa text-white" : "bg-white text-ameixa ring-1 ring-linha hover:ring-malva-300"
      }`}
    >
      {children}
    </button>
  );
}
