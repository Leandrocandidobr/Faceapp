"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FilePlus2, FileText } from "lucide-react";
import { db, proposalTotal, type ProposalStatus } from "@/lib/db";
import { brl, dataCurta } from "@/lib/format";
import { Avatar, Empty, LinkButton, PageHeader, Status } from "@/components/ui";

const FILTROS: { v: ProposalStatus | "todas"; l: string }[] = [
  { v: "todas", l: "Todas" },
  { v: "enviada", l: "Aguardando" },
  { v: "aceita", l: "Aceitas" },
  { v: "paga", l: "Pagas" },
  { v: "rascunho", l: "Rascunhos" },
];

export default function Propostas() {
  const [f, setF] = useState<ProposalStatus | "todas">("todas");
  const proposals = useLiveQuery(() => db.proposals.orderBy("createdAt").reverse().toArray(), []);
  const patients = useLiveQuery(() => db.patients.toArray(), []);
  const byId = useMemo(() => new Map((patients ?? []).map((p) => [p.id, p])), [patients]);
  const lista = (proposals ?? []).filter((p) => f === "todas" || p.status === f);

  const soma = (s: ProposalStatus[]) => (proposals ?? []).filter((p) => s.includes(p.status)).reduce((t, p) => t + proposalTotal(p), 0);

  return (
    <div>
      <PageHeader
        title="Propostas"
        subtitle="Orçamentos apresentados aos pacientes"
        action={
          <LinkButton href="/propostas/editar/" size="sm">
            <FilePlus2 size={16} /> Nova
          </LinkButton>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 ring-1 ring-linha">
          <p className="text-sm text-suave">Aguardando resposta</p>
          <p className="tabular mt-1 text-[22px] font-bold tracking-[-0.02em] text-ambar">{brl(soma(["enviada"]))}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 ring-1 ring-linha">
          <p className="text-sm text-suave">Aceitas e pagas</p>
          <p className="tabular mt-1 text-[22px] font-bold tracking-[-0.02em] text-salvia">{brl(soma(["aceita", "paga"]))}</p>
        </div>
        <p className="col-span-2 self-center text-xs leading-relaxed text-suave lg:col-span-1">
          O recebimento dos tratamentos é da clínica, pela maquininha ou Pix dela. Aqui você registra o status.
        </p>
      </div>

      <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0">
        {FILTROS.map((x) => (
          <button
            key={x.v}
            onClick={() => setF(x.v)}
            aria-pressed={f === x.v}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${f === x.v ? "bg-ameixa text-white" : "bg-white text-suave ring-1 ring-linha"}`}
          >
            {x.l}
          </button>
        ))}
      </div>

      {proposals && lista.length === 0 ? (
        <Empty icon={<FileText size={22} />} title="Nada por aqui" text="Monte uma proposta a partir de uma análise ou do zero." action={<LinkButton href="/propostas/editar/">Nova proposta</LinkButton>} />
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
          {lista.map((p) => (
            <li key={p.id}>
              <Link href={`/propostas/editar/?id=${p.id}`} className="flex items-center gap-3 p-4 hover:bg-porcelana">
                <Avatar name={byId.get(p.patientId)?.name ?? "?"} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-tinta">{byId.get(p.patientId)?.name ?? "Paciente removido"}</span>
                  <span className="block truncate text-sm text-suave">
                    {dataCurta(p.createdAt)} · {p.items.map((i) => i.desc.split(" (")[0]).join(", ") || "sem itens"}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="tabular font-semibold text-ameixa">{brl(proposalTotal(p))}</span>
                  <Status s={p.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
