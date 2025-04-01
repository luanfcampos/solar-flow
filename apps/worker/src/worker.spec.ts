/**
 * Testes do worker de propostas: renderização do PDF e idempotência do
 * processamento de jobs (não duplica PDFs no reprocessamento).
 */

import { describe, expect, it } from "vitest";
import { renderProposalPDF } from "./pdf/proposal-document.js";
import { buildPDFData } from "./processor.js";
import { processSendProposalJob } from "./processor.js";
import type { ProposalPDFData } from "./pdf/types.js";
import type { StoragePort } from "./storage/storage.port.js";
import type { PrismaClient } from "@prisma/client";
import { createGunzip } from "zlib";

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
    monthlyGeneration: [450, 420, 400, 380, 350, 320, 340, 380, 420, 450, 470, 460],
  },
  assumptions: {
    version: "v1.0.0",
    costPerWp: 3.5,
    degradationRate: 0.005,
    discountRate: 0.1,
    analysisYears: 25,
    selfConsumptionRatio: 0.3,
    emissionFactor: 0.106,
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

  it("deve conter entradas, resultados, premissas, fontes, limitações e validade", async () => {
    const buffer = await renderProposalPDF(pdfData);
    const text = extractPdfText(buffer);

    // Entradas do solicitante
    expect(text).toContain("Maria da Silva");
    expect(text).toContain("maria.silva@exemplo.com.br");
    expect(text).toContain("+55 31 99999-0000");
    expect(text).toContain("v1.0.0");

    // Resultados da simulação
    expect(text).toContain("3,50");
    expect(text).toContain("5400");
    expect(text).toContain("6000");
    // Premissas de cálculo
    expect(text).toContain("v1.0.0");
    expect(text).toContain("3,50");
    expect(text).toContain("0,5%");
    expect(text).toContain("10,0%");
    expect(text).toContain("25");
    expect(text).toContain("30,0%");
    expect(text).toContain("0,106");

    // Fontes
    expect(text).toContain("INPE/LABREN");
    expect(text).toContain("2017");
    expect(text).toContain("ANEEL");
    expect(text).toContain("MCTI");

    // Limitações
    expect(text).toContain("estimativa educacional");
    expect(text).toContain("Não promete economia");
    expect(text).toContain("grupo A");
    expect(text).toContain("baterias");

    // Validade (7 dias)
    expect(text).toContain("sete dias");
    expect(text).toContain("Data de emissão");
  });
});

function extractPdfText(buffer: Buffer): string {
  const content = buffer.toString("latin1");
  const streams: string[] = [];
  let idx = 0;
  while ((idx = content.indexOf("stream", idx)) !== -1) {
    const start = content.indexOf("\n", idx) + 1;
    const end = content.indexOf("endstream", start);
    if (end === -1) break;
    const compressed = content.slice(start, end);
    try {
      const gunzipped = createGunzip().compressSync(Buffer.from(compressed, "latin1"));
      streams.push(gunzipped.toString("latin1"));
    } catch {
      // Stream não comprimido: usa como está.
      streams.push(compressed);
    }
    idx = end + "endstream".length;
  }
  return streams.join(" ");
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
            simulation: null,
          };
        },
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
      { prisma, storage },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(uploads.length).toBe(1);
    expect(uploads[0].key).toBe("proposals/proposal-001.pdf");
    expect(updates.length).toBe(1);
    expect((updates[0].data as { status?: string }).status).toBe("sent");

    await processSendProposalJob(
      { prisma, storage },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(uploads.length).toBe(1);
    expect(updates.length).toBe(1);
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
      processSendProposalJob({ prisma, storage }, { data: { proposalId: "inexistente", leadId: "lead-001" } }),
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
            simulation: null,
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
      processSendProposalJob({ prisma, storage }, { data: { proposalId: "proposal-001", leadId: "lead-001" } }),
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
            simulation: null,
          };
        },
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
      processSendProposalJob({ prisma, storage }, { data: { proposalId: "proposal-001", leadId: "lead-001" } }),
    ).rejects.toThrow(/database write failed/);

    expect(updateAttempts).toBe(1);
    expect(findStatus).toBe("pending");

    // Retry: como o status ainda é "pending", o job tenta novamente e desta vez grava.
    await processSendProposalJob(
      { prisma, storage },
      { data: { proposalId: "proposal-001", leadId: "lead-001" } },
    );
    expect(updateAttempts).toBe(2);
    expect(findStatus).toBe("sent");
  });
});
