"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Barcode, Check, CreditCard, QrCode } from "lucide-react";
import { db } from "@/lib/db";
import { brl } from "@/lib/format";
import { PLANS, planById, type Plan } from "@/lib/plans";
import { Button, PageHeader, Sheet, Toast } from "@/components/ui";

type Metodo = "pix" | "cartao" | "boleto";
const METODOS: { v: Metodo; l: string; d: string; icon: typeof QrCode }[] = [
  { v: "pix", l: "Pix Automático", d: "Autoriza uma vez no app do banco; cobrança mensal recorrente.", icon: QrCode },
  { v: "cartao", l: "Cartão de crédito", d: "Cobrança mensal com recibo e aviso se falhar.", icon: CreditCard },
  { v: "boleto", l: "Boleto ou Pix avulso", d: "Para quando a cobrança automática não estiver disponível.", icon: Barcode },
];

export default function Planos() {
  const settings = useLiveQuery(() => db.settings.get("main"), []);
  const usadas = useLiveQuery(() => {
    const d = new Date();
    return db.analyses.where("createdAt").aboveOrEqual(new Date(d.getFullYear(), d.getMonth(), 1).toISOString()).count();
  }, []);
  const [escolha, setEscolha] = useState<Plan | null>(null);
  const [metodo, setMetodo] = useState<Metodo>("pix");
  const [etapa, setEtapa] = useState<"metodo" | "ok">("metodo");
  const [toast, setToast] = useState<string | null>(null);
  const atual = planById(settings?.plan ?? "profissional");
  const dias = settings ? Math.max(0, Math.ceil((new Date(settings.trialEndsAt).getTime() - Date.now()) / 86400000)) : 0;

  return (
    <div>
      <PageHeader title="Plano e assinatura" subtitle="Assinatura mensal da clínica" back="/mais/" />

      <section className="palco mb-8 rounded-[28px] p-6 text-white shadow-palco">
        <p className="text-sm text-white/65">Seu plano</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <p className="text-[28px] font-bold tracking-[-0.02em]">{atual.name}</p>
          <p className="text-white/70">
            período de teste · {dias} {dias === 1 ? "dia" : "dias"} restantes
          </p>
        </div>
        <div className="mt-5">
          <div className="flex justify-between text-sm">
            <span className="text-white/70">Análises neste mês</span>
            <span className="tabular font-semibold">
              {usadas ?? 0} de {atual.analyses}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-rose" style={{ width: `${Math.min(100, ((usadas ?? 0) / atual.analyses) * 100)}%` }} />
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((p) => {
          const eAtual = p.id === atual.id;
          return (
            <article
              key={p.id}
              className={`flex flex-col rounded-[24px] p-6 ${p.highlight ? "bg-white ring-2 ring-ameixa" : "bg-white ring-1 ring-linha"}`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ameixa">{p.name}</h2>
                {p.highlight && <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-ameixa">Mais escolhido</span>}
              </div>
              <p className="mt-3">
                <span className="tabular text-[34px] font-bold tracking-[-0.03em] text-ameixa">{brl(p.price).replace(",00", "")}</span>
                <span className="text-suave"> /mês</span>
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-[15px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check size={17} className="mt-0.5 shrink-0 text-salvia" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                className="mt-6 w-full"
                variant={eAtual ? "secundario" : p.highlight ? "primario" : "secundario"}
                onClick={() => {
                  setEscolha(p);
                  setEtapa("metodo");
                }}
              >
                {eAtual ? "Assinar este plano" : `Mudar para ${p.name}`}
              </Button>
            </article>
          );
        })}
      </div>

      <p className="mt-6 max-w-2xl text-xs leading-relaxed text-suave">
        Valores de validação comercial. Limites de análises protegem os custos de processamento e suporte. A clínica paga o aplicativo; o que ela
        recebe dos pacientes não passa por aqui.
      </p>

      <Sheet open={!!escolha} onClose={() => setEscolha(null)} title={etapa === "ok" ? "Assinatura ativa" : `Assinar ${escolha?.name ?? ""}`}>
        {escolha && etapa === "metodo" && (
          <div>
            <p className="mb-4 text-[15px] text-suave">
              {brl(escolha.price)} por mês · cancele quando quiser.
            </p>
            <div className="space-y-2" role="radiogroup">
              {METODOS.map((m) => (
                <button
                  key={m.v}
                  role="radio"
                  aria-checked={metodo === m.v}
                  onClick={() => setMetodo(m.v)}
                  className={`flex w-full gap-3 rounded-2xl bg-white p-4 text-left ring-1 ${metodo === m.v ? "ring-2 ring-ameixa" : "ring-linha"}`}
                >
                  <m.icon size={22} className="mt-0.5 shrink-0 text-malva" />
                  <span>
                    <span className="block font-semibold text-tinta">{m.l}</span>
                    <span className="block text-sm text-suave">{m.d}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 rounded-2xl bg-ambar-100 p-3 text-sm text-tinta">
              Ambiente de demonstração: nenhuma cobrança real é feita. A integração com o parceiro de pagamentos entra na versão comercial.
            </p>
            <Button
              size="lg"
              className="mt-5 w-full"
              onClick={async () => {
                await db.settings.update("main", { plan: escolha.id });
                setEtapa("ok");
              }}
            >
              Autorizar assinatura
            </Button>
          </div>
        )}
        {escolha && etapa === "ok" && (
          <div className="text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-salvia-100 text-salvia">
              <Check size={28} />
            </span>
            <p className="mt-4 text-lg font-bold text-ameixa">Plano {escolha.name} ativo</p>
            <p className="mt-1 text-[15px] text-suave">Acesso liberado no aplicativo. O recibo chega por e-mail.</p>
            <Button
              size="lg"
              className="mt-6 w-full"
              onClick={() => {
                setEscolha(null);
                setToast("Assinatura atualizada");
              }}
            >
              Concluir
            </Button>
          </div>
        )}
      </Sheet>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
