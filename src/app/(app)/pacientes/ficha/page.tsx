"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, ChevronLeft, FileText, MessageCircle, ScanFace, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { db, proposalTotal, type Analysis } from "@/lib/db";
import { brl, dataCurta, hora, idade, telefone } from "@/lib/format";
import { REGIONS } from "@/lib/faceModel";
import { PatientForm } from "@/components/PatientForm";
import { BlobImg, CompareSlider } from "@/components/BlobImg";
import { Avatar, Button, Empty, LinkButton, PageHeader, Segmented, Select, Status, Toast } from "@/components/ui";

type Aba = "analises" | "evolucao" | "propostas" | "agenda" | "dados";

export default function Ficha() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [aba, setAba] = useState<Aba>("analises");
  const [toast, setToast] = useState<string | null>(null);
  const p = useLiveQuery(() => db.patients.get(id), [id]);
  const analyses = useLiveQuery(() => db.analyses.where("patientId").equals(id).reverse().sortBy("createdAt"), [id]);
  const proposals = useLiveQuery(() => db.proposals.where("patientId").equals(id).reverse().sortBy("createdAt"), [id]);
  const appts = useLiveQuery(() => db.appointments.where("patientId").equals(id).sortBy("start"), [id]);

  if (p === undefined) return null;
  if (p === null || !p) {
    return (
      <div>
        <PageHeader title="Paciente não encontrado" back="/pacientes/" />
        <p className="text-suave">Esta ficha pode ter sido excluída.</p>
      </div>
    );
  }

  const anos = idade(p.birthDate);
  const wa = p.phone ? `https://wa.me/55${p.phone.replace(/\D/g, "")}` : null;

  return (
    <div>
      <Link href="/pacientes/" className="-ml-1 inline-flex h-10 items-center gap-1 pr-3 text-sm font-semibold text-malva hover:text-ameixa">
        <ChevronLeft size={20} /> Pacientes
      </Link>
      <section className="mb-6 mt-2 flex items-center gap-4">
        <Avatar name={p.name} size={64} tone="ameixa" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa">{p.name}</h1>
          <p className="mt-0.5 text-[15px] text-suave">
            {[anos ? `${anos} anos` : null, telefone(p.phone), `paciente desde ${dataCurta(p.createdAt)}`].filter(Boolean).join(" · ")}
          </p>
        </div>
      </section>

      <div className="mb-6 flex flex-wrap gap-2">
        <LinkButton href={`/analise/?paciente=${p.id}`}>
          <ScanFace size={18} /> Nova análise
        </LinkButton>
        <LinkButton href={`/agenda/?novo=1&paciente=${p.id}`} variant="secundario">
          <CalendarPlus size={18} /> Agendar
        </LinkButton>
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-ameixa ring-1 ring-linha hover:ring-malva-300"
          >
            <MessageCircle size={18} /> WhatsApp
          </a>
        )}
      </div>

      {p.consentAt ? (
        <p className="mb-6 flex items-center gap-2 text-sm text-salvia">
          <ShieldCheck size={16} /> Uso de imagem autorizado em {new Date(p.consentAt).toLocaleDateString("pt-BR")}
        </p>
      ) : (
        <div className="mb-6 flex flex-col gap-3 rounded-[20px] bg-ambar-100 p-4 sm:flex-row sm:items-center">
          <ShieldAlert size={20} className="shrink-0 text-ambar" />
          <p className="flex-1 text-sm text-tinta">Sem autorização de imagem registrada. Peça antes de fotografar.</p>
          <Button
            size="sm"
            variant="secundario"
            onClick={async () => {
              await db.patients.update(p.id, { consentAt: new Date().toISOString() });
              setToast("Autorização registrada");
            }}
          >
            Registrar autorização
          </Button>
        </div>
      )}

      <div className="-mx-5 mb-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
        <Segmented<Aba>
          value={aba}
          onChange={setAba}
          options={[
            { value: "analises", label: "Análises" },
            { value: "evolucao", label: "Evolução" },
            { value: "propostas", label: "Propostas" },
            { value: "agenda", label: "Agenda" },
            { value: "dados", label: "Dados" },
          ]}
        />
      </div>

      {aba === "analises" &&
        (analyses && analyses.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {analyses.map((a) => {
              const regs = REGIONS.filter((r) => (a.sim[r.key] ?? 0) > 0);
              return (
                <li key={a.id}>
                  <Link href={`/analise/?ver=${a.id}`} className="block overflow-hidden rounded-[22px] bg-white ring-1 ring-linha hover:ring-malva-300">
                    <div className="grid grid-cols-2 gap-px bg-linha">
                      <BlobImg blob={a.snapshotBefore ?? a.photos.frente} alt="Antes" className="aspect-[4/5] w-full object-cover" />
                      <BlobImg blob={a.snapshotAfter ?? a.photos.frente} alt="Simulação" className="aspect-[4/5] w-full object-cover" />
                    </div>
                    <div className="p-4">
                      <p className="font-semibold text-tinta">
                        {new Date(a.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
                      </p>
                      <p className="mt-0.5 text-sm text-suave">
                        {regs.length ? regs.map((r) => r.label).join(", ") : "Somente fotos e rosto 3D"}
                      </p>
                      {a.points && a.points.length > 0 && (
                        <div className="mt-2">
                          <p className="text-xs font-semibold text-ambar">Pontos de atenção revisados</p>
                          <ul className="mt-1 flex flex-wrap gap-1.5">
                            {a.points.map((pt) => (
                              <li key={pt.zone} className="rounded-full bg-ambar-100 px-2.5 py-0.5 text-xs font-medium text-tinta" title={pt.texto}>
                                {pt.label}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {a.notes && <p className="mt-2 line-clamp-2 text-sm text-tinta/80">{a.notes}</p>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty
            icon={<ScanFace size={22} />}
            title="Nenhuma análise ainda"
            text="Tire as fotos guiadas para ver o rosto em 3D e simular possibilidades junto com o paciente."
            action={<LinkButton href={`/analise/?paciente=${p.id}`}>Fazer primeira análise</LinkButton>}
          />
        ))}

      {aba === "evolucao" && <Evolucao analyses={analyses ?? []} />}

      {aba === "propostas" && (
        <div>
          <div className="mb-4">
            <LinkButton href={`/propostas/editar/?paciente=${p.id}`} size="sm" variant="secundario">
              <FileText size={16} /> Nova proposta
            </LinkButton>
          </div>
          {proposals && proposals.length > 0 ? (
            <ul className="divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
              {proposals.map((pr) => (
                <li key={pr.id}>
                  <Link href={`/propostas/editar/?id=${pr.id}`} className="flex items-center gap-3 p-4 hover:bg-porcelana">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-tinta">{pr.items.map((i) => i.desc).join(", ") || "Sem itens"}</span>
                      <span className="block text-sm text-suave">{dataCurta(pr.createdAt)}</span>
                    </span>
                    <Status s={pr.status} />
                    <span className="tabular w-24 text-right font-semibold text-ameixa">{brl(proposalTotal(pr))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-suave">Nenhuma proposta para este paciente.</p>
          )}
        </div>
      )}

      {aba === "agenda" &&
        (appts && appts.length > 0 ? (
          <ul className="divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
            {appts.map((a) => (
              <li key={a.id} className="flex items-center gap-4 p-4">
                <span className="w-24 shrink-0">
                  <span className="block font-semibold text-ameixa">{dataCurta(a.start)}</span>
                  <span className="tabular block text-sm text-suave">{hora(a.start)}</span>
                </span>
                <span className="flex-1 text-tinta">{a.type}</span>
                <Status s={a.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-suave">Nenhum horário marcado.</p>
        ))}

      {aba === "dados" && (
        <div className="max-w-xl">
          <PatientForm
            initial={p}
            submitLabel="Salvar alterações"
            onSubmit={async (d) => {
              await db.patients.update(p.id, d);
              setToast("Dados atualizados");
            }}
          />
          <div className="mt-10 border-t border-linha pt-6">
            <Button
              variant="perigo"
              onClick={async () => {
                if (!confirm(`Excluir ${p.name} e todas as fotos, análises, propostas e horários? Não dá para desfazer.`)) return;
                await db.transaction("rw", [db.patients, db.analyses, db.proposals, db.appointments], async () => {
                  await db.analyses.where("patientId").equals(p.id).delete();
                  await db.proposals.where("patientId").equals(p.id).delete();
                  await db.appointments.where("patientId").equals(p.id).delete();
                  await db.patients.delete(p.id);
                });
                router.replace("/pacientes/");
              }}
            >
              <Trash2 size={16} /> Excluir paciente
            </Button>
          </div>
        </div>
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Evolucao({ analyses }: { analyses: Analysis[] }) {
  const comFoto = [...analyses].filter((a) => a.photos.frente).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>("");
  useEffect(() => {
    if (comFoto.length >= 2) {
      setA((v) => v || comFoto[0]!.id);
      setB((v) => v || comFoto.at(-1)!.id);
    }
  }, [comFoto]);

  if (comFoto.length < 2) {
    return (
      <Empty
        icon={<ScanFace size={22} />}
        title="Evolução aparece a partir da segunda análise"
        text="No retorno, faça uma nova análise com a mesma luz e distância para comparar as fotos lado a lado."
      />
    );
  }
  const A = comFoto.find((x) => x.id === a);
  const B = comFoto.find((x) => x.id === b);
  const opt = (x: (typeof comFoto)[number]) => (
    <option key={x.id} value={x.id}>
      {new Date(x.createdAt).toLocaleDateString("pt-BR")}
    </option>
  );
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <CompareSlider
        before={A?.photos.frente}
        after={B?.photos.frente}
        labelBefore={A ? new Date(A.createdAt).toLocaleDateString("pt-BR") : "Antes"}
        labelAfter={B ? new Date(B.createdAt).toLocaleDateString("pt-BR") : "Depois"}
        className="aspect-[4/5] w-full max-w-md rounded-[24px]"
      />
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Antes</span>
          <Select value={a} onChange={(e) => setA(e.target.value)}>
            {comFoto.map(opt)}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Depois</span>
          <Select value={b} onChange={(e) => setB(e.target.value)}>
            {comFoto.map(opt)}
          </Select>
        </label>
        <p className="text-sm text-suave">Fotos reais de cada data, sem simulação. Diferenças de luz e ângulo afetam a comparação.</p>
      </div>
    </div>
  );
}
