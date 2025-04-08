/**
 * Processador de jobs da fila de propostas (worker executável separado).
 * Consome a fila BullMQ, renderiza o PDF da proposta, armazena-o de forma
 * privada e marca a proposta como enviada, sem duplicar PDFs.
 */

import { Worker } from "bullmq";
import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import { randomUUID } from "crypto";
import { createStorageAdapter } from "./storage/storage.factory.js";
import { renderProposalPDF } from "./pdf/proposal-document.js";
import type { ProposalPDFData } from "./pdf/types.js";
import type { StoragePort } from "./storage/storage.port.js";

const PROPOSALS_QUEUE = "proposals";
const SEND_PROPOSAL_JOB = "send-proposal";

interface SendProposalPayload {
  proposalId: string;
  leadId: string;
  recovery?: boolean;
}

interface RawSizing {
  installedKwp?: unknown;
  modules?: unknown;
  annualGeneration?: unknown;
  annualTargetConsumption?: unknown;
  requiredArea?: unknown;
  monthlyGeneration?: ReadonlyArray<unknown>;
}

interface RawFinance {
  totalInvestment?: unknown;
  npv?: unknown;
  irr?: unknown;
  simplePaybackYear?: unknown;
}

interface RawResults {
  sizing?: RawSizing;
  billing?: { savings?: unknown };
  finance?: RawFinance;
  emissions?: { annualAvoided?: unknown };
}

interface ProposalShape {
  id: string;
  status: string;
  expiresAt: Date | null;
  lead: {
    name: string;
    email: string;
    phone: string;
    consentVersion: string;
  };
  simulation: {
    cep: string | null;
    connectionType: string | null;
    monthlyConsumption: unknown;
    roofAzimuth: number | null;
    roofTilt: number | null;
    roofAvailableArea: number | null;
    assumption: {
      version: string;
      costPerWp: unknown;
      degradationRate: unknown;
      discountRate: unknown;
      analysisYears: unknown;
      selfConsumptionRatio: unknown;
      emissionFactor: unknown;
    } | null;
    results: unknown;
  } | null;
}

const toNumber = (value: unknown): number | null => (value == null ? null : Number(value));

export function buildPDFData(proposal: ProposalShape): ProposalPDFData {
  const simulation = proposal.simulation;
  const results = (simulation?.results ?? {}) as unknown as RawResults;
  const sizing = results.sizing ?? {};
  const finance = results.finance ?? {};
  const billing = results.billing ?? {};
  const emissions = results.emissions ?? {};
  const assumption = simulation?.assumption ?? null;

  const monthlyConsumption = (() => {
    const raw = simulation?.monthlyConsumption;
    if (Array.isArray(raw)) {
      return raw.reduce((acc: number, v) => acc + (Number(v) || 0), 0) / (raw.length || 1);
    }
    if (raw && typeof raw === "object" && "values" in raw) {
      const values = (raw as { values?: ReadonlyArray<unknown> }).values ?? [];
      return values.length
        ? values.reduce((acc: number, v) => acc + (Number(v) || 0), 0) / values.length
        : 0;
    }
    return typeof raw === "number" ? raw : 0;
  })();

  const monthlyGeneration: ReadonlyArray<number> = Array.isArray(sizing.monthlyGeneration)
    ? sizing.monthlyGeneration.map((g) => Number(g) || 0)
    : [];

  return {
    proposalId: proposal.id,
    proposalStatus: proposal.status,
    downloadValidUntil: proposal.expiresAt
      ? new Date(proposal.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
      : "",
    lead: {
      name: proposal.lead.name,
      email: proposal.lead.email,
      phone: proposal.lead.phone,
      consentVersion: proposal.lead.consentVersion,
    },
    simulation: simulation
      ? {
          cep: simulation.cep,
          connectionType: simulation.connectionType,
          monthlyConsumption,
          // Colunas Decimal do Prisma chegam como objetos.
          roofAzimuth: toNumber(simulation.roofAzimuth),
          roofTilt: toNumber(simulation.roofTilt),
          roofAvailableArea: toNumber(simulation.roofAvailableArea),
        }
      : undefined,
    calculation: {
      installedKwp: Number(sizing.installedKwp ?? 0),
      modules: Number(sizing.modules ?? 0),
      annualGeneration: Number(sizing.annualGeneration ?? 0),
      annualTargetConsumption: Number(sizing.annualTargetConsumption ?? 0),
      requiredArea: Number(sizing.requiredArea ?? 0),
      firstYearSavings: Number(billing.savings ?? 0),
      totalInvestment: Number(finance.totalInvestment ?? 0),
      npv: Number(finance.npv ?? 0),
      irr: finance.irr == null ? null : Number(finance.irr),
      simplePaybackYear: finance.simplePaybackYear == null ? null : Number(finance.simplePaybackYear),
      annualAvoidedEmissions: Number(emissions.annualAvoided ?? 0),
      irradianceSource: "Não informado",
      irradianceVersion: "",
      monthlyGeneration,
    },
    assumptions: {
      version: assumption?.version ?? "não informada",
      costPerWp: Number(assumption?.costPerWp ?? 0),
      degradationRate: Number(assumption?.degradationRate ?? 0),
      discountRate: Number(assumption?.discountRate ?? 0),
      analysisYears: Number(assumption?.analysisYears ?? 25),
      selfConsumptionRatio: Number(assumption?.selfConsumptionRatio ?? 0),
      emissionFactor: Number(assumption?.emissionFactor ?? 0),
    },
    generatedAt: new Date().toLocaleString("pt-BR"),
  };
}

/**
 * Processa um job de envio de proposta. Extraído para ser testável com doubles
 * de Prisma e armazenamento.
 */
export async function processSendProposalJob(
  ctx: { prisma: PrismaClient; storage: StoragePort },
  job: { data: SendProposalPayload },
): Promise<void> {
  if (!job.data?.proposalId) {
    return;
  }

  const { proposalId } = job.data;

  const proposal = await ctx.prisma.proposal.findUnique({
    where: { id: proposalId },
    include: {
      lead: true,
      simulation: { include: { assumption: true } },
    },
  });

  if (!proposal) {
    throw new Error(`Proposal ${proposalId} not found`);
  }

  // Já processado: não duplica o PDF (idem-potência do processamento).
  if (proposal.status === "sent") {
    return;
  }

  // A validade é definida antes da renderização para constar no próprio PDF.
  const downloadToken = randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const data = buildPDFData({ ...(proposal as unknown as ProposalShape), expiresAt });
  const buffer = await renderProposalPDF(data);

  await ctx.storage.upload(`proposals/${proposal.id}.pdf`, buffer, "application/pdf");

  await ctx.prisma.proposal.update({
    where: { id: proposal.id },
    data: {
      status: "sent",
      downloadToken,
      expiresAt,
    },
  });
}

export function runProcessor(connection: Redis, prisma: PrismaClient): Worker {
  const storage = createStorageAdapter();

  const worker = new Worker<SendProposalPayload>(
    PROPOSALS_QUEUE,
    async (job) => {
      if (job.name !== SEND_PROPOSAL_JOB) {
        return;
      }
      await processSendProposalJob({ prisma, storage }, job);
    },
    { connection },
  );

  return worker;
}
