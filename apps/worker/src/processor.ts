/**
 * Processador de jobs da fila de propostas (worker executável separado).
 * Consome a fila BullMQ, renderiza o PDF da proposta, armazena-o de forma
 * privada, marca a proposta como pronta e envia o link por e-mail, sem duplicar
 * PDFs nem reenviar mensagens.
 */

import { UnrecoverableError, Worker, type Job } from "bullmq";
import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import { randomUUID } from "crypto";
import { createStorageAdapter } from "./storage/storage.factory.js";
import { renderProposalPDF } from "./pdf/proposal-document.js";
import type { ProposalPDFData } from "./pdf/types.js";
import type { StoragePort } from "./storage/storage.port.js";
import { createMailAdapter } from "./mail/mail.factory.js";
import { MailUncertainError, type MailPort } from "./mail/mail.port.js";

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
  emissions?: { annualAvoided?: unknown; source?: { name?: string } };
  irradiance?: { source?: string; version?: string };
  tariff?: { source?: string };
  assumptions?: Partial<Record<EditablePremise | "fioBShareFrom2029", number>>;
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
    calculationVersion?: string;
    assumption: {
      version: string;
      upfrontExtras?: unknown;
      tariffAdjustmentRate?: unknown;
      omCostPercentage?: unknown;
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


type EditablePremise =
  | "costPerWp"
  | "upfrontExtras"
  | "tariffAdjustmentRate"
  | "degradationRate"
  | "discountRate"
  | "omCostPercentage"
  | "selfConsumptionRatio";
export function buildPDFData(proposal: ProposalShape): ProposalPDFData {
  const simulation = proposal.simulation;
  const results = (simulation?.results ?? {}) as unknown as RawResults;
  const sizing = results.sizing ?? {};
  const finance = results.finance ?? {};
  const billing = results.billing ?? {};
  const emissions = results.emissions ?? {};
  const assumption = simulation?.assumption ?? null;
  // Premissas congeladas com a simulação; a versão ativa cobre as antigas.
  const premise = (name: EditablePremise): number =>
    Number(results.assumptions?.[name] ?? assumption?.[name] ?? 0);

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
      irradianceSource: results.irradiance?.source ?? "Não registrada",
      irradianceVersion: results.irradiance?.version ?? "",
      emissionSource: emissions.source?.name ?? "Não registrada",
      tariffSource: results.tariff?.source ?? "Não registrada",
      monthlyGeneration,
    },
    assumptions: {
      version: simulation?.calculationVersion ?? assumption?.version ?? "não informada",
      costPerWp: premise("costPerWp"),
      upfrontExtras: premise("upfrontExtras"),
      tariffAdjustmentRate: premise("tariffAdjustmentRate"),
      degradationRate: premise("degradationRate"),
      discountRate: premise("discountRate"),
      omCostPercentage: premise("omCostPercentage"),
      analysisYears: Number(assumption?.analysisYears ?? 25),
      selfConsumptionRatio: premise("selfConsumptionRatio"),
      fioBShareFrom2029: Number(results.assumptions?.fioBShareFrom2029 ?? 1),
      emissionFactor: Number(assumption?.emissionFactor ?? 0),
    },
    generatedAt: new Date().toLocaleString("pt-BR"),
  };
}

/**
 * Envia o link uma única vez. "sending" e "uncertain" não são reenviados
 * automaticamente; só uma falha confirmada volta para "pending".
 */
async function deliverEmail(
  ctx: { prisma: PrismaClient; mail: MailPort },
  proposal: { id: string; to: string; token: string },
): Promise<void> {
  const where = { id: proposal.id };
  const claimed = await ctx.prisma.proposal.updateMany({
    where: { ...where, emailStatus: { in: ["pending", "failed"] } },
    data: { emailStatus: "sending" },
  });
  if (claimed.count === 0) {
    return;
  }

  const webUrl = process.env["WEB_URL"] ?? "http://localhost:3000";
  const link = `${webUrl}/proposta/${proposal.id}?token=${encodeURIComponent(proposal.token)}`;
  try {
    await ctx.mail.sendProposalLink(proposal.to, link);
  } catch (err) {
    if (err instanceof MailUncertainError) {
      await ctx.prisma.proposal.update({ where, data: { emailStatus: "uncertain" } });
      console.warn("Envio de e-mail com resultado incerto", { proposalId: proposal.id });
      return;
    }
    await ctx.prisma.proposal.update({ where, data: { emailStatus: "pending" } });
    throw err;
  }
  await ctx.prisma.proposal.update({ where, data: { emailStatus: "sent" } });
}

/**
 * Processa um job de envio de proposta. Extraído para ser testável com doubles
 * de Prisma, armazenamento e e-mail.
 */
export async function processSendProposalJob(
  ctx: { prisma: PrismaClient; storage: StoragePort; mail: MailPort },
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

  let token = proposal.downloadToken;

  // Sem simulação não há cálculo: o PDF sairia zerado.
  if (!proposal.simulation && ["pending", "failed"].includes(proposal.status)) {
    await ctx.prisma.proposal.update({ where: { id: proposal.id }, data: { status: "failed" } });
    throw new UnrecoverableError("Proposta sem simulação vinculada");
  }

  // Já gerado: não duplica o PDF (idempotência do processamento).
  // "failed" volta aqui quando o admin reprocessa o job.
  if (proposal.status === "pending" || proposal.status === "failed") {
    // A validade é definida antes da renderização para constar no próprio PDF.
    // O token já existe quando a API mostrou o link a quem fez o pedido.
    token ??= randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const data = buildPDFData({ ...(proposal as unknown as ProposalShape), expiresAt });
    const buffer = await renderProposalPDF(data);

    await ctx.storage.upload(`proposals/${proposal.id}.pdf`, buffer, "application/pdf");

    await ctx.prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        status: "sent",
        downloadToken: token,
        expiresAt,
      },
    });
  }

  if (token) {
    await deliverEmail(ctx, { id: proposal.id, to: proposal.lead.email, token });
  }
}

/**
 * Registra o que não foi entregue quando a fila desiste do job. O status trata
 * da geração do PDF; a falha só do e-mail fica em emailStatus.
 */
export async function recordFailure(
  prisma: PrismaClient,
  job: Pick<Job<SendProposalPayload>, "name" | "data" | "getState">,
): Promise<void> {
  if (job.name !== SEND_PROPOSAL_JOB || !job.data?.proposalId) return;
  if ((await job.getState()) !== "failed") return; // ainda haverá nova tentativa

  const id = job.data.proposalId;
  const notGenerated = await prisma.proposal.updateMany({
    where: { id, status: "pending" },
    data: { status: "failed" },
  });
  if (notGenerated.count === 0) {
    await prisma.proposal.updateMany({
      where: { id, status: { in: ["sent", "downloaded"] }, emailStatus: "pending" },
      data: { emailStatus: "failed" },
    });
  }
}

export function watchFailures(worker: Worker<SendProposalPayload>, prisma: PrismaClient): void {
  worker.on("failed", (job) => {
    if (!job) return;
    recordFailure(prisma, job).catch(() => {
      console.error("Não foi possível registrar a falha da proposta", { jobId: job.id });
    });
  });
}

export function runProcessor(connection: Redis, prisma: PrismaClient): Worker {
  const storage = createStorageAdapter();
  const mail = createMailAdapter();

  const worker = new Worker<SendProposalPayload>(
    PROPOSALS_QUEUE,
    async (job) => {
      if (job.name !== SEND_PROPOSAL_JOB) {
        return;
      }
      await processSendProposalJob({ prisma, storage, mail }, job);
    },
    { connection },
  );
  watchFailures(worker, prisma);

  return worker;
}
