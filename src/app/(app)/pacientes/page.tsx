"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, Search, UserPlus, Users } from "lucide-react";
import { db } from "@/lib/db";
import { dataCurta, idade } from "@/lib/format";
import { Avatar, Empty, LinkButton, PageHeader } from "@/components/ui";

export default function Pacientes() {
  const [q, setQ] = useState("");
  const patients = useLiveQuery(() => db.patients.orderBy("name").toArray(), []);
  const analyses = useLiveQuery(() => db.analyses.toArray(), []);
  const appts = useLiveQuery(() => db.appointments.toArray(), []);

  const lista = useMemo(() => {
    const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const termo = norm(q.trim());
    return (patients ?? []).filter((p) => !termo || norm(p.name).includes(termo) || (p.phone ?? "").includes(termo));
  }, [patients, q]);

  const ultimaVisita = (id: string) => {
    const ts = [
      ...(analyses ?? []).filter((a) => a.patientId === id).map((a) => a.createdAt),
      ...(appts ?? []).filter((a) => a.patientId === id && a.status === "concluido").map((a) => a.start),
    ].sort();
    return ts.at(-1);
  };
  const nAnalises = (id: string) => (analyses ?? []).filter((a) => a.patientId === id).length;

  return (
    <div>
      <PageHeader
        title="Pacientes"
        subtitle={patients ? `${patients.length} cadastrados` : " "}
        action={
          <LinkButton href="/pacientes/novo/" size="sm">
            <UserPlus size={16} /> Novo
          </LinkButton>
        }
      />
      <div className="relative mb-5">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-malva" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nome ou telefone"
          className="h-12 w-full rounded-full bg-white pl-11 pr-4 text-[15px] ring-1 ring-linha placeholder:text-malva-300 focus:outline-none focus:ring-2 focus:ring-malva"
          aria-label="Buscar paciente"
        />
      </div>

      {patients && lista.length === 0 ? (
        <Empty
          icon={<Users size={22} />}
          title={q ? "Ninguém encontrado" : "Nenhum paciente ainda"}
          text={q ? "Confira a grafia ou busque pelo telefone." : "Cadastre o primeiro paciente para começar os atendimentos."}
          action={!q && <LinkButton href="/pacientes/novo/">Cadastrar paciente</LinkButton>}
        />
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
          {lista.map((p) => {
            const uv = ultimaVisita(p.id);
            const n = nAnalises(p.id);
            const anos = idade(p.birthDate);
            return (
              <li key={p.id}>
                <Link href={`/pacientes/ficha/?id=${p.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-porcelana">
                  <Avatar name={p.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-tinta">{p.name}</span>
                    <span className="block truncate text-sm text-suave">
                      {[anos ? `${anos} anos` : null, uv ? `última visita ${dataCurta(uv)}` : "sem visitas", n ? `${n} ${n === 1 ? "análise" : "análises"}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {!p.consentAt && (
                    <span className="hidden rounded-full bg-ambar-100 px-2.5 py-1 text-xs font-semibold text-ambar sm:inline">
                      Sem autorização de imagem
                    </span>
                  )}
                  <ChevronRight size={18} className="text-malva-300" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
