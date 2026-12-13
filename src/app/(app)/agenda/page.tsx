"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";
import { db, TIPOS_ATENDIMENTO, type Appointment, type ApptStatus } from "@/lib/db";
import { hora, mesmoDia, uid } from "@/lib/format";
import { Avatar, Button, Field, Input, PageHeader, Select, Sheet, Status, Textarea, Toast } from "@/components/ui";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function inicioSemana(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const wd = (x.getDay() + 6) % 7; // segunda = 0
  x.setDate(x.getDate() - wd);
  return x;
}

export default function Agenda() {
  const sp = useSearchParams();
  const router = useRouter();
  const [dia, setDia] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [semana, setSemana] = useState(() => inicioSemana(new Date()));
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<Appointment | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const appts = useLiveQuery(() => db.appointments.orderBy("start").toArray(), []);
  const patients = useLiveQuery(() => db.patients.orderBy("name").toArray(), []);
  const byId = useMemo(() => new Map((patients ?? []).map((p) => [p.id, p])), [patients]);

  useEffect(() => {
    if (sp.get("novo")) setNovo(true);
  }, [sp]);

  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(semana);
    d.setDate(d.getDate() + i);
    return d;
  });
  const doDia = (appts ?? []).filter((a) => mesmoDia(new Date(a.start), dia));
  const hoje = new Date();

  const status = async (a: Appointment, s: ApptStatus) => {
    await db.appointments.update(a.id, { status: s });
    setAberto(null);
    setToast(s === "confirmado" ? "Horário confirmado" : s === "concluido" ? "Atendimento concluído" : s === "faltou" ? "Falta registrada" : "Atualizado");
  };

  return (
    <div>
      <PageHeader
        title="Agenda"
        subtitle={((t) => t.charAt(0).toUpperCase() + t.slice(1))(dia.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))}
        action={
          <Button size="sm" onClick={() => setNovo(true)}>
            <CalendarPlus size={16} /> Novo horário
          </Button>
        }
      />

      <div className="mb-6 flex items-center gap-2">
        <button
          onClick={() => setSemana((s) => new Date(s.getFullYear(), s.getMonth(), s.getDate() - 7))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ameixa hover:bg-nevoa"
          aria-label="Semana anterior"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="grid flex-1 grid-cols-7 gap-1">
          {dias.map((d) => {
            const sel = mesmoDia(d, dia);
            const n = (appts ?? []).filter((a) => mesmoDia(new Date(a.start), d)).length;
            const eHoje = mesmoDia(d, hoje);
            return (
              <button
                key={d.toISOString()}
                onClick={() => setDia(d)}
                aria-pressed={sel}
                className={`flex flex-col items-center rounded-2xl py-2 transition-colors ${sel ? "bg-ameixa text-white" : "hover:bg-nevoa"}`}
              >
                <span className={`text-[11px] font-medium ${sel ? "text-white/70" : "text-suave"}`}>{DIAS[d.getDay()]}</span>
                <span className={`tabular text-[17px] font-bold ${sel ? "" : eHoje ? "text-malva" : "text-ameixa"}`}>{d.getDate()}</span>
                <span className={`mt-1 h-1.5 w-1.5 rounded-full ${n ? (sel ? "bg-rose" : "bg-malva") : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
        <button
          onClick={() => setSemana((s) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ameixa hover:bg-nevoa"
          aria-label="Próxima semana"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <h2 className="mb-3 text-lg font-bold capitalize text-ameixa">
        {mesmoDia(dia, hoje) ? "Hoje" : dia.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
      </h2>

      {doDia.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-linha p-8 text-center">
          <p className="text-[15px] text-suave">Dia livre.</p>
          <Button variant="secundario" size="sm" className="mt-3" onClick={() => setNovo(true)}>
            Marcar horário
          </Button>
        </div>
      ) : (
        <ol className="space-y-2">
          {doDia.map((a) => {
            const p = byId.get(a.patientId);
            return (
              <li key={a.id}>
                <button onClick={() => setAberto(a)} className="flex w-full items-center gap-4 rounded-[20px] bg-white p-4 text-left ring-1 ring-linha hover:ring-malva-300">
                  <span className="w-14 shrink-0">
                    <span className="tabular block text-[17px] font-bold text-ameixa">{hora(a.start)}</span>
                    <span className="tabular block text-xs text-suave">{a.durationMin} min</span>
                  </span>
                  <span className="hidden sm:block">
                    <Avatar name={p?.name ?? "?"} size={40} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-tinta">{p?.name ?? "Paciente removido"}</span>
                    <span className="block truncate text-sm text-suave">{a.type}</span>
                  </span>
                  <Status s={a.status} />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <NovoHorario
        open={novo}
        dia={dia}
        pacienteInicial={sp.get("paciente") ?? undefined}
        patients={patients ?? []}
        onClose={() => {
          setNovo(false);
          if (sp.get("novo")) router.replace("/agenda/");
        }}
        onSaved={(d) => {
          setNovo(false);
          const x = new Date(d);
          x.setHours(0, 0, 0, 0);
          setDia(x);
          setSemana(inicioSemana(x));
          setToast("Horário marcado");
          if (sp.get("novo")) router.replace("/agenda/");
        }}
      />

      <Sheet open={!!aberto} onClose={() => setAberto(null)} title={aberto ? `${hora(aberto.start)} · ${aberto.type}` : ""}>
        {aberto && (
          <div>
            <Link href={`/pacientes/ficha/?id=${aberto.patientId}`} className="mb-5 flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-linha">
              <Avatar name={byId.get(aberto.patientId)?.name ?? "?"} />
              <span className="flex-1 font-semibold">{byId.get(aberto.patientId)?.name}</span>
              <Status s={aberto.status} />
            </Link>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secundario" onClick={() => status(aberto, "confirmado")}>
                Confirmar
              </Button>
              <Button variant="secundario" onClick={() => status(aberto, "concluido")}>
                Concluir
              </Button>
              <Button variant="secundario" onClick={() => status(aberto, "faltou")}>
                Registrar falta
              </Button>
              <Button
                variant="perigo"
                onClick={async () => {
                  if (!confirm("Desmarcar este horário?")) return;
                  await db.appointments.delete(aberto.id);
                  setAberto(null);
                  setToast("Horário desmarcado");
                }}
              >
                Desmarcar
              </Button>
            </div>
            {byId.get(aberto.patientId)?.phone && (
              <a
                className="mt-3 flex h-12 items-center justify-center gap-2 rounded-full bg-salvia font-semibold text-white hover:opacity-90"
                target="_blank"
                rel="noreferrer"
                href={`https://wa.me/55${byId.get(aberto.patientId)!.phone!.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Olá, ${byId.get(aberto.patientId)!.name.split(" ")[0]}! Passando para confirmar seu horário de ${new Date(aberto.start).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} às ${hora(aberto.start)}. Podemos confirmar?`,
                )}`}
              >
                <MessageCircle size={18} /> Lembrar pelo WhatsApp
              </a>
            )}
            <Link href={`/analise/?paciente=${aberto.patientId}`} className="mt-3 flex h-12 items-center justify-center rounded-full bg-ameixa font-semibold text-white">
              Iniciar análise
            </Link>
          </div>
        )}
      </Sheet>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function NovoHorario({
  open,
  dia,
  pacienteInicial,
  patients,
  onClose,
  onSaved,
}: {
  open: boolean;
  dia: Date;
  pacienteInicial?: string;
  patients: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (iso: string) => void;
}) {
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const [pid, setPid] = useState(pacienteInicial ?? "");
  const [data, setData] = useState(ymd(dia));
  const [hr, setHr] = useState("09:00");
  const [dur, setDur] = useState(60);
  const [tipo, setTipo] = useState(TIPOS_ATENDIMENTO[0]!);
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (open) {
      setData(ymd(dia));
      if (pacienteInicial) setPid(pacienteInicial);
      setErro("");
    }
  }, [open, dia, pacienteInicial]);

  return (
    <Sheet open={open} onClose={onClose} title="Novo horário">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!pid) return setErro("Escolha o paciente.");
          const [y, m, d] = data.split("-").map(Number);
          const [h, mi] = hr.split(":").map(Number);
          const start = new Date(y!, m! - 1, d!, h!, mi!).toISOString();
          await db.appointments.add({ id: uid(), patientId: pid, start, durationMin: dur, type: tipo, status: "agendado", notes: obs || undefined });
          onSaved(start);
        }}
      >
        <Field label="Paciente">
          <Select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Selecione…</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data">
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </Field>
          <Field label="Horário">
            <Input type="time" value={hr} onChange={(e) => setHr(e.target.value)} step={900} required />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">
            <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_ATENDIMENTO.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Duração">
            <Select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
              {[30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Observação">
          <Textarea value={obs} onChange={(e) => setObs(e.target.value)} className="min-h-16" placeholder="Opcional" />
        </Field>
        {erro && <p className="text-sm text-[#a2384b]">{erro}</p>}
        <Button type="submit" size="lg" className="w-full">
          Marcar horário
        </Button>
      </form>
    </Sheet>
  );
}
