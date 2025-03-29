-- Migration: 003_add_simulation_and_download_fields_to_proposal
-- Adiciona campos para vincular a proposta à simulação de origem e controlar
-- o download privado e expiração do link do PDF (7 dias).

ALTER TABLE "Proposal" ADD COLUMN "simulationId" TEXT;
ALTER TABLE "Proposal" ADD COLUMN "downloadToken" TEXT;
ALTER TABLE "Proposal" ADD COLUMN "expiresAt" TIMESTAMP(3);

ALTER TABLE "Proposal"
  ADD CONSTRAINT "Proposal_simulationId_fkey"
  FOREIGN KEY ("simulationId") REFERENCES "Simulation"(id);

CREATE INDEX "Proposal_simulationId_idx" ON "Proposal"("simulationId");
CREATE INDEX "Proposal_downloadToken_idx" ON "Proposal"("downloadToken");
