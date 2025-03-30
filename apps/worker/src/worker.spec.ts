/**
 * Testes do worker de propostas: renderização do PDF.
 */

import { describe, expect, it } from "vitest";
import { renderProposalPDF } from "./pdf/proposal-document.js";
import type { ProposalPDFData } from "./pdf/types.js";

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
});
