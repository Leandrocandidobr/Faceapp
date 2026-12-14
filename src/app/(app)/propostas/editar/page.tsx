"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Minus, Plus, Share2, Trash2 } from "lucide-react";
import { CATALOGO, db, proposalTotal, type Proposal, type ProposalStatus } from "@/lib/db";
import { brl, uid } from "@/lib/format";
import { REGIONS } from "@/lib/faceModel";
import { BlobImg } from "@/components/BlobImg";
import { Button, Field, Input, PageHeader, Select, Textarea, Toast } from "@/components/ui";

const STATUS: { v: ProposalStatus; l: string }[] = [
  { v: "rascunho", l: "Rascunho" },
  { v: "enviada", l: "Enviada" },
  { v: "aceita", l: "Aceita" },
  { v: "paga", l: "Paga" },
  { v: "recusada", l: "Recusada" },
];

const ymd = (iso: string) => iso.slice(0, 10);

export default function EditarProposta() {
  const sp = useSearchParams();
  const router = useRouter();
  const id = sp.get("id");
  const [p, setP] = useState<Proposal | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const patients = useLiveQuery(() => db.patients.orderBy("name").toArray(), []);
  const settings = useLiveQuery(() => db.settings.get("main"), []);
  const analysis = useLiveQuery(() => (p?.analysisId ? db.analyses.get(p.analysisId) : undefined), [p?.analysisId]);

  useEffect(() => {
    (async () => {
      if (id) {
        const x = await db.proposals.get(id);
        if (x) return setP(x);
      }
      const val = new Date();
      val.setDate(val.getDate() + 15);
      setP({
        id: uid(),
        patientId: sp.get("paciente") ?? "",
        analysisId: sp.get("analise") ?? undefined,
        items: [],
        discount: 0,
        installments: 1,
        status: "rascunho",
        createdAt: new Date().toISOString(),
        validUntil: val.toISOString(),
      });
    })();
  }, [id, sp]);

  if (!p) return null;
  const set = (patch: Partial<Proposal>) => setP((v) => (v ? { ...v, ...patch } : v));
  const subtotal = p.items.reduce((s, i) => s + i.qty * i.price, 0);
  const total = proposalTotal(p);
  const paciente = patients?.find((x) => x.id === p.patientId);
  const regs = analysis ? REGIONS.filter((r) => (analysis.sim[r.key] ?? 0) > 0) : [];

  const salvar = async (patch: Partial<Proposal> = {}) => {
    if (!p.patientId) {
      setToast("Escolha o paciente antes de salvar");
      return false;
    }
    const final = { ...p, ...patch };
    await db.proposals.put(final);
    setP(final);
    if (!id) router.replace(`/propostas/editar/?id=${final.id}`);
    return true;
  };

  const texto = () => {
    const linhas = p.items.map((i) => `• ${i.desc}${i.qty > 1 ? ` (x${i.qty})` : ""}: ${brl(i.qty * i.price)}`);
    const parc = p.installments > 1 ? `\nEm até ${p.installments}x de ${brl(total / p.installments)}` : "";
    return `Proposta · ${settings?.clinic ?? ""}\nPaciente: ${paciente?.name ?? ""}\n\n${linhas.join("\n")}${
      p.discount ? `\nDesconto: -${brl(p.discount)}` : ""
    }\n\nTotal: ${brl(total)}${parc}\nVálida até ${new Date(p.validUntil).toLocaleDateString("pt-BR")}.\n\nImagens de simulação são ilustrativas e não garantem resultado.`;
  };

  return (
    <div className="pb-40 lg:pb-8">
      <PageHeader title={id ? "Proposta" : "Nova proposta"} back={true} />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Field label="Paciente">
            <Select value={p.patientId} onChange={(e) => set({ patientId: e.target.value })}>
              <option value="">Selecione…</option>
              {(patients ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>

          {analysis && (
            <div className="flex items-center gap-4 rounded-[20px] bg-white p-3 ring-1 ring-linha">
              <BlobImg blob={analysis.snapshotAfter ?? analysis.photos.frente} alt="Simulação" className="h-20 w-16 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-tinta">Análise de {new Date(analysis.createdAt).toLocaleDateString("pt-BR")}</p>
                <p className="mt-0.5 text-sm text-suave">
                  {regs.length ? `Regiões conversadas: ${regs.map((r) => r.label.toLowerCase()).join(", ")}` : "Sem regiões simuladas"}
                </p>
                {analysis.points && analysis.points.length > 0 && (
                  <p className="mt-0.5 text-sm text-suave">
                    Pontos de atenção revisados: {analysis.points.map((pt) => pt.label.toLowerCase()).join(", ")}
                  </p>
                )}
              </div>
            </div>
          )}

          <section>
            <h2 className="mb-3 font-bold text-ameixa">Itens</h2>
            {p.items.length > 0 && (
              <ul className="mb-4 space-y-2">
                {p.items.map((it, k) => (
                  <li key={it.id} className="rounded-[20px] bg-white p-3 ring-1 ring-linha">
                    <div className="flex gap-2">
                      <input
                        value={it.desc}
                        onChange={(e) => set({ items: p.items.map((x, j) => (j === k ? { ...x, desc: e.target.value } : x)) })}
                        className="h-10 min-w-0 flex-1 rounded-xl px-2 font-semibold text-tinta focus:bg-porcelana focus:outline-none"
                        aria-label="Descrição"
                      />
                      <button
                        onClick={() => set({ items: p.items.filter((_, j) => j !== k) })}
                        className="grid h-10 w-10 place-items-center rounded-full text-suave hover:bg-nevoa"
                        aria-label="Remover item"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                    <div className="mt-1 flex items-center gap-3 px-2">
                      <div className="flex items-center rounded-full bg-nevoa">
                        <button
                          onClick={() => set({ items: p.items.map((x, j) => (j === k ? { ...x, qty: Math.max(1, x.qty - 1) } : x)) })}
                          className="grid h-9 w-9 place-items-center"
                          aria-label="Diminuir"
                        >
                          <Minus size={15} />
                        </button>
                        <span className="tabular w-6 text-center text-sm font-semibold">{it.qty}</span>
                        <button
                          onClick={() => set({ items: p.items.map((x, j) => (j === k ? { ...x, qty: x.qty + 1 } : x)) })}
                          className="grid h-9 w-9 place-items-center"
                          aria-label="Aumentar"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                      <span className="text-sm text-suave">×</span>
                      <label className="flex items-center gap-1 rounded-xl bg-nevoa px-3">
                        <span className="text-sm text-suave">R$</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          value={it.price}
                          onChange={(e) => set({ items: p.items.map((x, j) => (j === k ? { ...x, price: Number(e.target.value) || 0 } : x)) })}
                          className="tabular h-9 w-24 bg-transparent text-sm font-semibold focus:outline-none"
                          aria-label="Valor unitário"
                        />
                      </label>
                      <span className="tabular ml-auto font-semibold text-ameixa">{brl(it.qty * it.price)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mb-2 text-sm text-suave">Adicionar do catálogo</p>
            <div className="flex flex-wrap gap-2">
              {CATALOGO.map((c) => (
                <button
                  key={c.desc}
                  onClick={() => set({ items: [...p.items, { id: uid(), desc: c.desc, qty: 1, price: c.price }] })}
                  className="rounded-full bg-white px-3.5 py-2 text-sm text-tinta ring-1 ring-linha hover:ring-malva-300"
                >
                  {c.desc}
                </button>
              ))}
              <button
                onClick={() => set({ items: [...p.items, { id: uid(), desc: "Item personalizado", qty: 1, price: 0 }] })}
                className="rounded-full bg-rose-100 px-3.5 py-2 text-sm font-semibold text-ameixa"
              >
                + Personalizado
              </button>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Desconto (R$)">
              <Input type="number" inputMode="decimal" min={0} value={p.discount} onChange={(e) => set({ discount: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Parcelas" hint="Conforme a forma de pagamento da clínica">
              <Select value={p.installments} onChange={(e) => set({ installments: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "À vista" : `${n}x de ${brl(total / n)}`}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Válida até">
              <Input type="date" value={ymd(p.validUntil)} onChange={(e) => set({ validUntil: new Date(e.target.value + "T23:00:00").toISOString() })} />
            </Field>
          </div>

          <Field label="Observações para o paciente">
            <Textarea value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Cuidados, intervalo entre sessões, o que está incluso…" />
          </Field>

          <section>
            <h2 className="mb-3 font-bold text-ameixa">Situação</h2>
            <div className="flex flex-wrap gap-2">
              {STATUS.map((s) => (
                <button
                  key={s.v}
                  onClick={() => set({ status: s.v })}
                  aria-pressed={p.status === s.v}
                  className={`h-9 rounded-full px-4 text-sm font-semibold ${p.status === s.v ? "bg-ameixa text-white" : "bg-white text-suave ring-1 ring-linha"}`}
                >
                  {s.l}
                </button>
              ))}
            </div>
          </section>

          {id && (
            <Button
              variant="perigo"
              size="sm"
              onClick={async () => {
                if (!confirm("Excluir esta proposta?")) return;
                await db.proposals.delete(p.id);
                router.replace("/propostas/");
              }}
            >
              <Trash2 size={15} /> Excluir proposta
            </Button>
          )}
        </div>

        {/* Resumo */}
        <aside className="fixed inset-x-0 bottom-[76px] z-30 border-t border-linha bg-white/95 px-5 py-4 backdrop-blur lg:sticky lg:top-6 lg:bottom-auto lg:h-fit lg:rounded-[24px] lg:border-0 lg:p-6 lg:ring-1 lg:ring-linha">
          <div className="hidden space-y-2 text-sm lg:block">
            <div className="flex justify-between text-suave">
              <span>Subtotal</span>
              <span className="tabular">{brl(subtotal)}</span>
            </div>
            <div className="flex justify-between text-suave">
              <span>Desconto</span>
              <span className="tabular">-{brl(p.discount || 0)}</span>
            </div>
            <div className="border-t border-linha pt-2" />
          </div>
          <div className="flex items-center gap-3 lg:flex-col lg:items-stretch">
            <div className="flex-1">
              <p className="text-xs text-suave lg:text-sm">Total</p>
              <p className="tabular text-[22px] font-bold tracking-[-0.02em] text-ameixa lg:text-[28px]">{brl(total)}</p>
              {p.installments > 1 && <p className="tabular text-xs text-suave lg:text-sm">ou {p.installments}x de {brl(total / p.installments)}</p>}
            </div>
            <Button
              variant="secundario"
              className="lg:w-full"
              onClick={async () => {
                if (!(await salvar(p.status === "rascunho" ? { status: "enviada" } : {}))) return;
                const t = texto();
                if (navigator.share) {
                  try {
                    await navigator.share({ title: "Proposta", text: t });
                    return;
                  } catch {}
                }
                await navigator.clipboard?.writeText(t).catch(() => {});
                setToast("Texto da proposta copiado");
              }}
            >
              <Share2 size={16} /> <span className="hidden sm:inline">Compartilhar</span>
            </Button>
            <Button
              className="lg:w-full"
              onClick={async () => {
                if (await salvar()) setToast("Proposta salva");
              }}
            >
              Salvar
            </Button>
          </div>
        </aside>
      </div>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
