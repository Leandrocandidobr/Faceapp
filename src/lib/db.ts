"use client";

import Dexie, { type Table } from "dexie";
import { uid } from "./format";
import type { PlanId } from "./plans";

// ---------- Tipos ----------
export interface Patient {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  birthDate?: string;
  notes?: string;
  consentAt?: string; // autorização de uso de imagem
  createdAt: string;
}

export type ApptStatus = "agendado" | "confirmado" | "concluido" | "faltou";
export interface Appointment {
  id: string;
  patientId: string;
  start: string; // ISO
  durationMin: number;
  type: string;
  status: ApptStatus;
  notes?: string;
}

export type PoseKey = "frente" | "esquerda" | "direita";
export type RegionKey = "labios" | "malar" | "mandibula" | "queixo" | "nariz" | "olheiras";
export type ZoneKey = "testa" | "olhos" | "macas" | "nariz" | "labios" | "mandibula";

/** Ponto de atenção confirmado pelo profissional no mapa facial (marcação visual, não diagnóstico). */
export interface AttentionPoint {
  zone: ZoneKey;
  label: string;
  texto: string;
  sugestao?: string;
  origem: "sugerido" | "manual";
  revisadoEm: string;
}

export interface Analysis {
  id: string;
  patientId: string;
  createdAt: string;
  photos: Partial<Record<PoseKey, Blob>>;
  landmarks?: number[]; // 468 * 3 (x,y,z normalizados) da foto de frente
  imageAspect?: number; // largura / altura da foto de frente
  sim: Partial<Record<RegionKey, number>>;
  snapshotBefore?: Blob;
  snapshotAfter?: Blob;
  notes?: string;
  points?: AttentionPoint[]; // pontos de atenção revisados pelo profissional
  pointsReviewed?: boolean;
}

export type ProposalStatus = "rascunho" | "enviada" | "aceita" | "paga" | "recusada";
export interface ProposalItem {
  id: string;
  desc: string;
  qty: number;
  price: number;
}
export interface Proposal {
  id: string;
  patientId: string;
  analysisId?: string;
  items: ProposalItem[];
  discount: number; // em reais
  installments: number;
  status: ProposalStatus;
  createdAt: string;
  validUntil: string;
  notes?: string;
}

export interface Settings {
  id: "main";
  professional: string;
  title: string; // "Dra.", "Dr.", ""
  clinic: string;
  email: string;
  plan: PlanId;
  trialEndsAt: string;
}

// ---------- Banco local (IndexedDB) ----------
class FaceDB extends Dexie {
  patients!: Table<Patient, string>;
  appointments!: Table<Appointment, string>;
  analyses!: Table<Analysis, string>;
  proposals!: Table<Proposal, string>;
  settings!: Table<Settings, string>;

  constructor() {
    super("faceplan");
    this.version(1).stores({
      patients: "id, name, createdAt",
      appointments: "id, patientId, start",
      analyses: "id, patientId, createdAt",
      proposals: "id, patientId, status, createdAt",
      settings: "id",
    });
  }
}

export const db = new FaceDB();

// ---------- Catálogo de procedimentos (sugestão para propostas) ----------
export const CATALOGO = [
  { desc: "Preenchimento labial (1 ml)", price: 1400 },
  { desc: "Preenchimento malar (por lado)", price: 1300 },
  { desc: "Contorno mandibular (2 ml)", price: 2600 },
  { desc: "Projeção de mento (1 ml)", price: 1350 },
  { desc: "Rinomodelação", price: 1800 },
  { desc: "Preenchimento de olheiras", price: 1500 },
  { desc: "Toxina — terço superior", price: 1200 },
  { desc: "Bioestimulador de colágeno (frasco)", price: 2200 },
  { desc: "Skinbooster (sessão)", price: 900 },
  { desc: "Retorno de avaliação", price: 0 },
];

export const TIPOS_ATENDIMENTO = [
  "Avaliação facial",
  "Retorno",
  "Procedimento",
  "Revisão de 15 dias",
  "Sessão de skinbooster",
];

// ---------- Dados de demonstração ----------
const NOMES = [
  ["Mariana Alves", "62991234567", "1991-04-12"],
  ["Juliana Costa", "62998761234", "1987-09-03"],
  ["Renata Figueiredo", "62981110022", "1979-01-25"],
  ["Camila Rocha", "62993334455", "1995-11-30"],
  ["Patrícia Moura", "62984445566", "1983-06-18"],
  ["Luana Martins", "62995556677", "1998-02-07"],
  ["Beatriz Nogueira", "62996667788", "1990-08-21"],
] as const;

function at(dayOffset: number, h: number, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

let seeding: Promise<void> | null = null;
export function seedIfEmpty(profile?: { name?: string; email?: string }) {
  seeding ??= doSeed(profile).finally(() => {
    seeding = null;
  });
  return seeding;
}

async function doSeed(profile?: { name?: string; email?: string }) {
  const count = await db.settings.count();
  if (count > 0) return;

  const now = new Date().toISOString();
  const patients: Patient[] = NOMES.map(([name, phone, birthDate], i) => ({
    id: uid(),
    name,
    phone,
    birthDate,
    email: name.toLowerCase().split(" ")[0] + "@email.com",
    createdAt: at(-60 + i * 7, 10),
    consentAt: i < 5 ? at(-60 + i * 7, 10) : undefined,
  }));

  const p = (i: number) => patients[i]!.id;
  const appts: Appointment[] = [
    { id: uid(), patientId: p(0), start: at(0, 9, 0), durationMin: 60, type: "Avaliação facial", status: "confirmado" },
    { id: uid(), patientId: p(1), start: at(0, 10, 30), durationMin: 45, type: "Procedimento", status: "confirmado" },
    { id: uid(), patientId: p(3), start: at(0, 14, 0), durationMin: 30, type: "Revisão de 15 dias", status: "agendado" },
    { id: uid(), patientId: p(5), start: at(0, 16, 30), durationMin: 60, type: "Avaliação facial", status: "agendado" },
    { id: uid(), patientId: p(2), start: at(1, 9, 30), durationMin: 60, type: "Procedimento", status: "agendado" },
    { id: uid(), patientId: p(4), start: at(1, 15, 0), durationMin: 30, type: "Retorno", status: "agendado" },
    { id: uid(), patientId: p(6), start: at(2, 11, 0), durationMin: 60, type: "Avaliação facial", status: "agendado" },
    { id: uid(), patientId: p(0), start: at(3, 10, 0), durationMin: 45, type: "Procedimento", status: "agendado" },
    { id: uid(), patientId: p(1), start: at(-2, 9, 0), durationMin: 60, type: "Avaliação facial", status: "concluido" },
    { id: uid(), patientId: p(4), start: at(-3, 14, 0), durationMin: 30, type: "Retorno", status: "faltou" },
    { id: uid(), patientId: p(2), start: at(-6, 10, 0), durationMin: 60, type: "Avaliação facial", status: "concluido" },
  ];

  const proposals: Proposal[] = [
    {
      id: uid(),
      patientId: p(1),
      items: [
        { id: uid(), desc: "Preenchimento labial (1 ml)", qty: 1, price: 1400 },
        { id: uid(), desc: "Skinbooster (sessão)", qty: 2, price: 900 },
      ],
      discount: 200,
      installments: 6,
      status: "aceita",
      createdAt: at(-2, 10),
      validUntil: at(13, 23),
    },
    {
      id: uid(),
      patientId: p(2),
      items: [
        { id: uid(), desc: "Contorno mandibular (2 ml)", qty: 1, price: 2600 },
        { id: uid(), desc: "Projeção de mento (1 ml)", qty: 1, price: 1350 },
      ],
      discount: 0,
      installments: 10,
      status: "enviada",
      createdAt: at(-6, 11),
      validUntil: at(9, 23),
    },
    {
      id: uid(),
      patientId: p(4),
      items: [{ id: uid(), desc: "Toxina — terço superior", qty: 1, price: 1200 }],
      discount: 0,
      installments: 1,
      status: "paga",
      createdAt: at(-20, 11),
      validUntil: at(-5, 23),
    },
  ];

  const name = profile?.name?.trim() || "Clara Mendes";
  await db.transaction("rw", [db.patients, db.appointments, db.proposals, db.settings], async () => {
    await db.patients.bulkAdd(patients);
    await db.appointments.bulkAdd(appts);
    await db.proposals.bulkAdd(proposals);
    await db.settings.put({
      id: "main",
      professional: name,
      title: "Dra.",
      clinic: "Clínica Essenza",
      email: profile?.email || "clara@essenza.com.br",
      plan: "profissional",
      trialEndsAt: at(14, 23),
    });
  });
  void now;
}

export async function resetDemo() {
  await db.delete();
  await db.open();
}

export const proposalTotal = (p: Pick<Proposal, "items" | "discount">) =>
  Math.max(0, p.items.reduce((s, it) => s + it.qty * it.price, 0) - (p.discount || 0));
