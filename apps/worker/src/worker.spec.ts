/**
 * Testes do worker de propostas: renderização do PDF e idempotência do
 * processamento de jobs (não duplica PDFs no reprocessamento).
 */

import { describe, expect, it } from "vitest";
import { renderProposalPDF } from "./pdf/proposal-document.js";
import { buildPDFData } from "./processor.js";
import { processSendProposalJob, watchFailures } from "./processor.js";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { ProposalPDFData } from "./pdf/types.js";
import type { StoragePort } from "./storage/storage.port.js";
import { MailUncertainError, type MailPort } from "./mail/mail.port.js";
import type { PrismaClient } from "@prisma/client";
import { gunzipSync } from "zlib";

const pdfData: ProposalPDFData = {
  proposalId: "proposal-001",
  proposalStatus: "pending",
  downloadValidUntil: "",
  lead: {
    name: "Maria da Silva",
    email: "maria.silva@exemplo.com.br",
    phone: "+55 31 99999-0000",
    consentVersion: "v1.0.0",
  },
  calculation: {
    installedKwp: 3.5,
    modules: 7,
    annualGeneration: 5400,
    annualTargetConsumption: 6000,
    requiredArea: 7.7,
    firstYearSavings: 1200,
    totalInvestment: 12250,
    npv: 41.32,
    irr: 0.1307,
    simplePaybackYear: 9.5,
    annualAvoidedEmissions: 0.57,
    irradianceSource: "INPE/LABREN",
    irradianceVersion: "2017",
    emissionSource: "MCTI, média anual do SIN no ano-base 2023",
    tariffSource: "Demonstração",
    monthlyGeneration: [450, 420, 400, 380, 350, 320, 340, 380, 420, 450, 470, 460],
  },
  assumptions: {
    version: "v1.0.0",
    upfrontExtras: 0,
    tariffAdjustmentRate: 0.05,
    omCostPercentage: 0.01,
    costPerWp: 3.5,
    degradationRate: 0.005,
    discountRate: 0.1,
    analysisYears: 25,
    selfConsumptionRatio: 0.3,
    fioBShareFrom2029: 1,
    emissionFactor: 0.0385,
  },
  generatedAt: "22/03/2025, 17:47:49",
};

describe("renderProposalPDF", () => {
  it("deve gerar um buffer de PDF válido com cabeçalho %PDF", async () => {
    const buffer = await renderProposalPDF(pdfData);

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("deve conter estrutura de conteúdo renderizado (streams, página, fonte)", async () => {
    const buffer = await renderProposalPDF(pdfData);
    const text = extractPdfText(buffer);

    // O PDF deve conter streams de conteúdo renderizados (não apenas cabeçalho vazio).
    const streamCount = (text.match(/stream/g) ?? []).length;
    expect(streamCount).toBeGreaterThan(0);

    // O buffer deve ter tamanho substancial, indicando conteúdo renderizado.
    expect(buffer.length).toBeGreaterThan(2000);

    // A fonte registrada (Helvetica) deve constar no documento.
    expect(text).toContain("Helvetica");

    // A estrutura do PDF deve incluir objetos de página e conteúdo.
    expect(text).toContain("/Type");
    expect(text).toContain("/Page");
    expect(text).toContain("/Font");
  });
});

function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const parts: string[] = [raw];
  let idx = 0;
  while ((idx = raw.indexOf("stream", idx)) !== -1) {
    const start = raw.indexOf("\n", idx) + 1;
    const end = raw.indexOf("endstream", start);
    if (end === -1) break;
    const compressed = Buffer.from(raw.slice(start, end), "latin1");
    try {
      parts.push(gunzipSync(compressed).toString("latin1"));
    } catch {
      parts.push(raw.slice(start, end));
    }
    idx = end + "endstream".length;
  }
  return parts.join(" ");
}

describe("buildPDFData", () => {
  const baseProposal = {
    id: "proposal-001",
    status: "pending",
    expiresAt: null,
    lead: {
      name: "Maria da Silva",
      email: "maria.silva@exemplo.com.br",
      phone: "+55 31 99999-0000",
      consentVersion: "v1.0.0",
    },
    simulation: null,
  } as unknown as { id: string; status: string; expiresAt: Date | null; lead: { name: string; email: string; phone: string; consentVersion: string }; simulation: null };

  it("usa as premissas congeladas da simulação recalculada", () => {
    const data = buildPDFData({
      ...baseProposal,
      simulation: {
        calculationVersion: "v1.0.0-calc2-custom",
        results: { assumptions: { costPerWp: 7 } },
        assumption: { version: "v1.0.0", costPerWp: 3.5, discountRate: 0.1 },
      },
    } as unknown as Parameters<typeof buildPDFData>[0]);

    expect(data.assumptions.costPerWp).toBe(7);
    expect(data.assumptions.discountRate).toBe(0.1);
    expect(data.assumptions.version).toBe("v1.0.0-calc2-custom");
  });

  it("deve montar os dados do PDF a partir da proposta", () => {
    const data = buildPDFData(baseProposal);

    expect(data.proposalId).toBe("proposal-001");
    expect(data.lead.name).toBe("Maria da Silva");
    expect(data.lead.email).toBe("maria.silva@exemplo.com.br");
    expect(data.calculation.installedKwp).toBe(0);
    expect(data.calculation.modules).toBe(0);
    expect(data.assumptions.version).toBe("não informada");
  });
});

const mail: MailPort = { sendProposalLink: async () => {} };

describe("processSendProposalJob", () => {
  it("deve gerar o PDF uma vez e não duplicar no reprocessamento", async () => {
    const uploads: Array<{ key: string; buffer: Buffer }> = [];
    const updates: Array<{ id: string; data: unknown }> = [];
    let findStatus = "pending";

    const prisma = {
      proposal: {
        findUnique: async (args: { where: { id: string }; include: unknown }) => {
          const id = args.where.id;
          if (id !== "proposal-001") {
            return null;
          }
          return {
            id,
            status: findStatus,
            expiresAt: null,
            lead: {
              name: "Maria da Silva",
              email: "maria.silva@exemplo.com.br",
              phone: "+55 31 99999-0000",
              consentVersion: "v1.0.0",
            },
            simulation: {},
          };
        },
        updateMany: async () => ({ count: 0 }),
        update: async (args: { where: { id: string }; data: unknown }) => {
          updates.push({ id: args.where.id, data: args.data });
          if (args.where.id === "proposal-001") {
            findStatus = "sent";
          }
          return args.where;
        },
      },
    } as unknown as PrismaClient;

    const storage = {
      upload: async (key: string, _buffer: Buffer, _contentType: string) => {
        uploads.push({ key, buffer: _buffer });
        return { key, path: `/fake/${key}` };
      },
      getSignedUrl: async () => "http://localhost:3333/fake",
    } as unknown as StoragePort;

    await processSendProposalJob(
      { prisma, storage, mail },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(uploads.length).toBe(1);
    expect(uploads[0].key).toBe("proposals/proposal-001.pdf");
    expect(updates.length).toBe(1);
    expect((updates[0].data as { status?: string }).status).toBe("sent");

    await processSendProposalJob(
      { prisma, storage, mail },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(uploads.length).toBe(1);
    expect(updates.length).toBe(1);
  });

  it("não gera PDF para proposta sem simulação e a marca como falha", async () => {
    const updates: unknown[] = [];
    let uploads = 0;
    const prisma = {
      proposal: {
        findUnique: async () => ({ id: "proposal-001", status: "pending", downloadToken: null, simulation: null }),
        update: async (args: { data: unknown }) => updates.push(args.data),
      },
    } as unknown as PrismaClient;
    const storage = { upload: async () => ++uploads } as unknown as StoragePort;

    await expect(
      processSendProposalJob({ prisma, storage, mail }, { data: { proposalId: "proposal-001", leadId: "lead-001" } }),
    ).rejects.toThrow(/sem simulação/);
    expect(updates).toEqual([{ status: "failed" }]);
    expect(uploads).toBe(0);
  });

  it("deve lançar erro quando a proposta não existe", async () => {
    const prisma = {
      proposal: {
        findUnique: async () => null,
      },
    } as unknown as PrismaClient;
    const storage = {
      upload: async () => ({ key: "", path: "" }),
      getSignedUrl: async () => "",
    } as unknown as StoragePort;

    await expect(
      processSendProposalJob({ prisma, storage, mail }, { data: { proposalId: "inexistente", leadId: "lead-001" } }),
    ).rejects.toThrow(/not found/);
  });

  it("deve propagar erro quando o armazenamento falha (job falhado)", async () => {
    const prisma = {
      proposal: {
        findUnique: async (args: { where: { id: string }; include: unknown }) => {
          if (args.where.id !== "proposal-001") {
            return null;
          }
          return {
            id: "proposal-001",
            status: "pending",
            expiresAt: null,
            lead: {
              name: "Maria da Silva",
              email: "maria.silva@exemplo.com.br",
              phone: "+55 31 99999-0000",
              consentVersion: "v1.0.0",
            },
            simulation: {},
          };
        },
      },
    } as unknown as PrismaClient;

    const storage = {
      upload: async () => {
        throw new Error("storage unavailable");
      },
      getSignedUrl: async () => "",
    } as unknown as StoragePort;

    await expect(
      processSendProposalJob({ prisma, storage, mail }, { data: { proposalId: "proposal-001", leadId: "lead-001" } }),
    ).rejects.toThrow(/storage unavailable/);
  });

  it("deve manter status pendente quando o upload ocorre mas a gravação falha (envio incerto)", async () => {
    let findStatus = "pending";
    let updateAttempts = 0;

    const prisma = {
      proposal: {
        findUnique: async (args: { where: { id: string }; include: unknown }) => {
          if (args.where.id !== "proposal-001") {
            return null;
          }
          return {
            id: "proposal-001",
            status: findStatus,
            expiresAt: null,
            lead: {
              name: "Maria da Silva",
              email: "maria.silva@exemplo.com.br",
              phone: "+55 31 99999-0000",
              consentVersion: "v1.0.0",
            },
            simulation: {},
          };
        },
        updateMany: async () => ({ count: 0 }),
        update: async () => {
          updateAttempts++;
          if (updateAttempts === 1) {
            throw new Error("database write failed");
          }
          findStatus = "sent";
          return { id: "proposal-001" };
        },
      },
    } as unknown as PrismaClient;

    const storage = {
      upload: async (key: string, _buffer: Buffer, _contentType: string) => {
        return { key, path: `/fake/${key}` };
      },
      getSignedUrl: async () => "",
    } as unknown as StoragePort;

    // Primeira tentativa: upload ocorre, gravação falha → envio incerto.
    await expect(
      processSendProposalJob({ prisma, storage, mail }, { data: { proposalId: "proposal-001", leadId: "lead-001" } }),
    ).rejects.toThrow(/database write failed/);

    expect(updateAttempts).toBe(1);
    expect(findStatus).toBe("pending");

    // Retry: como o status ainda é "pending", o job tenta novamente e desta vez grava.
    await processSendProposalJob(
      { prisma, storage, mail },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(updateAttempts).toBe(2);
    expect(findStatus).toBe("sent");
  });
});

describe("entrega do e-mail", () => {
  function setup() {
    const row = {
      id: "proposal-001",
      status: "pending",
      emailStatus: "pending",
      downloadToken: null as string | null,
      expiresAt: null as Date | null,
      lead: { name: "Maria", email: "maria@exemplo.com.br", phone: "0", consentVersion: "v1.0.0" },
      simulation: {},
    };
    const prisma = {
      proposal: {
        findUnique: async () => ({ ...row }),
        update: async ({ data }: { data: object }) => Object.assign(row, data),
        updateMany: async ({ where, data }: { where: { emailStatus: { in: string[] } }; data: object }) => {
          if (!where.emailStatus.in.includes(row.emailStatus)) return { count: 0 };
          Object.assign(row, data);
          return { count: 1 };
        },
      },
    } as unknown as PrismaClient;
    let uploads = 0;
    const storage = {
      upload: async () => {
        uploads++;
        return { key: "", path: "" };
      },
    } as unknown as StoragePort;
    const run = (mailPort: MailPort) =>
      processSendProposalJob(
        { prisma, storage, mail: mailPort },
        { data: { proposalId: "proposal-001", leadId: "lead-001" } },
      );
    return { row, run, uploads: () => uploads };
  }

  it("reenvia após falha confirmada sem gerar outro PDF", async () => {
    const { row, run, uploads } = setup();
    await expect(
      run({ sendProposalLink: async () => Promise.reject(new Error("rejected")) }),
    ).rejects.toThrow("rejected");
    expect(row.emailStatus).toBe("pending");

    const links: string[] = [];
    const ok: MailPort = { sendProposalLink: async (_to, link) => void links.push(link) };
    await run(ok);
    await run(ok);

    expect(links).toHaveLength(1);
    expect(links[0]).toContain(`/proposta/proposal-001?token=${row.downloadToken}`);
    expect(row.emailStatus).toBe("sent");
    expect(uploads()).toBe(1);
  });

  it("mantém o token do link já mostrado a quem fez o pedido", async () => {
    const { row, run, uploads } = setup();
    row.downloadToken = "token-na-tela";
    await run({ sendProposalLink: async () => undefined });
    expect(row).toMatchObject({ status: "sent", downloadToken: "token-na-tela" });
    expect(uploads()).toBe(1);
  });

  it("gera e envia quando o admin reprocessa uma proposta que falhou", async () => {
    const { row, run, uploads } = setup();
    row.status = "failed";
    await run({ sendProposalLink: async () => {} });

    expect(row.status).toBe("sent");
    expect(row.emailStatus).toBe("sent");
    expect(uploads()).toBe(1);
  });

  it("não reenvia quando o resultado do envio é incerto", async () => {
    const { row, run } = setup();
    let calls = 0;
    const uncertain: MailPort = {
      sendProposalLink: async () => {
        calls++;
        throw new MailUncertainError("no answer");
      },
    };
    await run(uncertain);
    await run(uncertain);

    expect(calls).toBe(1);
    expect(row.emailStatus).toBe("uncertain");
  });
});

describe("falha definitiva na fila", () => {
  type Where = { status?: unknown; emailStatus?: unknown };

  /** Roda um job que sempre falha, em uma fila real, até a BullMQ desistir. */
  async function exhaust(status: string) {
    const connection = new Redis(process.env["REDIS_URL"] ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
    });
    const name = `test-failures-${Date.now()}-${status}`;
    const row = { status, emailStatus: "pending" };
    let attempts = 0;
    const statusesBeforeEachAttempt: string[] = [];
    const matches = (value: string, filter: unknown): boolean =>
      filter === undefined ||
      filter === value ||
      ((filter as { in?: string[] }).in?.includes(value) ?? false);

    let done: () => void;
    const recorded = new Promise<void>((resolve) => (done = resolve));
    const prisma = {
      proposal: {
        updateMany: async ({ where, data }: { where: Where; data: Partial<typeof row> }) => {
          if (!matches(row.status, where.status) || !matches(row.emailStatus, where.emailStatus)) {
            return { count: 0 };
          }
          Object.assign(row, data);
          done();
          return { count: 1 };
        },
      },
    } as unknown as PrismaClient;

    const queue = new Queue(name, { connection });
    const worker = new Worker(
      name,
      async () => {
        attempts++;
        statusesBeforeEachAttempt.push(`${row.status}/${row.emailStatus}`);
        throw new Error("storage unavailable");
      },
      { connection },
    );
    watchFailures(worker, prisma);
    await queue.add("send-proposal", { proposalId: "proposal-001", leadId: "lead-001" }, { attempts: 3 });
    await recorded;

    await worker.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
    return { row, attempts, statusesBeforeEachAttempt };
  }

  it("marca a proposta como falha só depois da última tentativa", async () => {
    const { row, attempts, statusesBeforeEachAttempt } = await exhaust("pending");

    expect(attempts).toBe(3);
    expect(statusesBeforeEachAttempt).toEqual(Array(3).fill("pending/pending"));
    expect(row).toEqual({ status: "failed", emailStatus: "pending" });
  });

  it("mantém o PDF disponível quando só o e-mail falhou", async () => {
    const { row } = await exhaust("sent");

    expect(row).toEqual({ status: "sent", emailStatus: "failed" });
  });
});
