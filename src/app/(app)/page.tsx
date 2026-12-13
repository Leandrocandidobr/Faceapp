"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, ChevronRight, FileText, ScanFace, UserPlus, Users } from "lucide-react";
import { db, proposalTotal, type Appointment, type Patient } from "@/lib/db";
import { brl, dataLonga, hora, mesmoDia, saudacao } from "@/lib/format";
import { planById } from "@/lib/plans";
import { MeshEmblem } from "@/components/MeshEmblem";
import { Avatar, LinkButton, Status } from "@/components/ui";

export default function Inicio() {
  const settings = useLiveQuery(() => db.settings.get("main"), []);
  const patients = useLiveQuery(() => db.patients.toArray(), []);
  const appts = useLiveQuery(() => db.appointments.orderBy("start").toArray(), []);
  const proposals = useLiveQuery(() => db.proposals.toArray(), []);
  const analysesMonth = useLiveQuery(() => {
    const d = new Date();
    const ini = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
    return db.analyses.where("createdAt").aboveOrEqual(ini).count();
  }, []);

  const byId = new Map<string, Patient>((patients ?? []).map((p) => [p.id, p]));
  const now = new Date();
  const hoje = (appts ?? []).filter((a) => mesmoDia(new Date(a.start), now));
  const proxima = (appts ?? []).find((a) => new Date(a.start).getTime() + a.durationMin * 60000 > now.getTime() && a.status !== "faltou" && a.status !== "concluido");
  const abertas = (proposals ?? []).filter((p) => p.status === "enviada");
  const plan = planById(settings?.plan ?? "profissional");
  const usadas = analysesMonth ?? 0;
  const nome = settings ? `${settings.title} ${settings.professional.split(" ")[0]}`.trim() : "";

  return (
    <div className="lg:pt-2">
      <header className="flex items-center justify-between gap-4 pb-6 pt-4">
        <div>
          <p className="text-sm text-suave">{dataLonga(now)}</p>
          <h1 className="mt-0.5 text-[28px] font-bold leading-tight tracking-[-0.025em] text-ameixa lg:text-[34px]">
            {saudacao(now)}
            {nome && `, ${nome}`}
          </h1>
        </div>
        <Link href="/mais/" className="lg:hidden" aria-label="Perfil e ajustes">
          <Avatar name={settings?.professional ?? "C"} tone="ameixa" />
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          {/* Palco: começar atendimento */}
          <section className="palco relative overflow-hidden rounded-[28px] p-6 text-white shadow-palco lg:p-8">
            <MeshEmblem className="pointer-events-none absolute -right-14 -top-2 h-[110%] w-[58%] opacity-80 sm:-right-4 sm:w-[48%] sm:opacity-95" />
            <div className="relative max-w-[72%] sm:max-w-[55%]">
              <h2 className="text-[22px] font-bold leading-tight tracking-[-0.02em] lg:text-[26px]">Comece um atendimento</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-white/70">
                Fotos guiadas, rosto em 3D e simulação para conversar com o paciente.
              </p>
              <LinkButton href="/analise/" variant="rose" className="mt-5 whitespace-nowrap">
                <ScanFace size={18} /> Iniciar atendimento
              </LinkButton>
            </div>
            {proxima && byId.get(proxima.patientId) && (
              <Link
                href={`/analise/?paciente=${proxima.patientId}`}
                className="relative mt-6 flex items-center gap-3 rounded-2xl bg-white/10 p-3 backdrop-blur transition-colors hover:bg-white/15"
              >
                <Avatar name={byId.get(proxima.patientId)!.name} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-white/60">
                    Próxima · {mesmoDia(new Date(proxima.start), now) ? "hoje" : new Date(proxima.start).toLocaleDateString("pt-BR", { weekday: "long" })} às {hora(proxima.start)}
                  </span>
                  <span className="block truncate text-[15px] font-semibold">{byId.get(proxima.patientId)!.name}</span>
                </span>
                <span className="text-sm font-semibold text-rose">Analisar</span>
              </Link>
            )}
          </section>

          {/* Agenda de hoje */}
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-lg font-bold text-ameixa">Hoje</h2>
              <Link href="/agenda/" className="text-sm font-semibold text-malva hover:text-ameixa">
                Abrir agenda
              </Link>
            </div>
            {hoje.length === 0 ? (
              <p className="rounded-[20px] bg-white p-5 text-[15px] text-suave ring-1 ring-linha">
                Nenhum horário marcado para hoje.
              </p>
            ) : (
              <ol className="overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
                {hoje.map((a, i) => (
                  <Linha key={a.id} a={a} p={byId.get(a.patientId)} first={i === 0} now={now} />
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {/* Atalhos */}
          <section className="grid grid-cols-4 gap-2 rounded-[24px] bg-white p-3 ring-1 ring-linha lg:grid-cols-2 lg:gap-3 lg:p-4">
            {[
              { href: "/pacientes/novo/", label: "Novo paciente", icon: UserPlus },
              { href: "/agenda/?novo=1", label: "Agendar", icon: CalendarPlus },
              { href: "/propostas/editar/", label: "Nova proposta", icon: FileText },
              { href: "/pacientes/", label: "Pacientes", icon: Users },
            ].map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-[12px] font-medium leading-tight text-tinta hover:bg-nevoa lg:flex-row lg:px-3 lg:text-left lg:text-sm"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-100 text-ameixa">
                  <s.icon size={20} />
                </span>
                {s.label}
              </Link>
            ))}
          </section>

          {/* Propostas aguardando */}
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-lg font-bold text-ameixa">Aguardando resposta</h2>
              <Link href="/propostas/" className="text-sm font-semibold text-malva hover:text-ameixa">
                Ver propostas
              </Link>
            </div>
            {abertas.length === 0 ? (
              <p className="rounded-[20px] bg-white p-5 text-[15px] text-suave ring-1 ring-linha">Nenhuma proposta em aberto.</p>
            ) : (
              <ul className="divide-y divide-linha overflow-hidden rounded-[20px] bg-white ring-1 ring-linha">
                {abertas.map((p) => (
                  <li key={p.id}>
                    <Link href={`/propostas/editar/?id=${p.id}`} className="flex items-center gap-3 p-4 hover:bg-porcelana">
                      <Avatar name={byId.get(p.patientId)?.name ?? "?"} size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-tinta">{byId.get(p.patientId)?.name}</span>
                        <span className="block text-sm text-suave">
                          {p.items.length} {p.items.length === 1 ? "item" : "itens"} · válida até{" "}
                          {new Date(p.validUntil).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                        </span>
                      </span>
                      <span className="tabular font-semibold text-ameixa">{brl(proposalTotal(p))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Uso do plano */}
          <Link href="/planos/" className="block rounded-[20px] bg-nevoa p-5 hover:bg-linha/70">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-suave">Análises neste mês</span>
              <span className="text-sm font-semibold text-ameixa">Plano {plan.name}</span>
            </div>
            <p className="mt-1 tabular text-[26px] font-bold tracking-[-0.02em] text-ameixa">
              {usadas} <span className="text-base font-medium text-suave">de {plan.analyses}</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-malva" style={{ width: `${Math.min(100, (usadas / plan.analyses) * 100)}%` }} />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

function Linha({ a, p, first, now }: { a: Appointment; p?: Patient; first: boolean; now: Date }) {
  const ini = new Date(a.start);
  const fim = new Date(ini.getTime() + a.durationMin * 60000);
  const agora = ini <= now && now < fim;
  const passou = fim <= now;
  return (
    <li className={`${first ? "" : "border-t border-linha"}`}>
      <Link
        href={p ? `/pacientes/ficha/?id=${p.id}` : "/agenda/"}
        className={`flex items-center gap-4 p-4 hover:bg-porcelana ${passou ? "opacity-60" : ""}`}
      >
        <span className="w-12 shrink-0 text-right">
          <span className="tabular block text-[15px] font-semibold text-ameixa">{hora(a.start)}</span>
          <span className="tabular block text-xs text-suave">{a.durationMin} min</span>
        </span>
        <span className={`h-10 w-[3px] shrink-0 rounded-full ${agora ? "bg-salvia" : "bg-linha"}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-tinta">{p?.name ?? "Paciente"}</span>
          <span className="block truncate text-sm text-suave">{agora ? "Em atendimento · " : ""}{a.type}</span>
        </span>
        <Status s={a.status} />
        <ChevronRight size={18} className="hidden text-malva-300 sm:block" />
      </Link>
    </li>
  );
}
