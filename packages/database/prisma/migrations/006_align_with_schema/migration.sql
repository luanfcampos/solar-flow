-- DropForeignKey
ALTER TABLE "Proposal" DROP CONSTRAINT "Proposal_leadId_fkey";

-- DropForeignKey
ALTER TABLE "Proposal" DROP CONSTRAINT "Proposal_simulationId_fkey";

-- DropForeignKey
ALTER TABLE "RefreshToken" DROP CONSTRAINT "RefreshToken_replacedById_fkey";

-- DropForeignKey
ALTER TABLE "RefreshToken" DROP CONSTRAINT "RefreshToken_userId_fkey";

-- DropForeignKey
ALTER TABLE "Simulation" DROP CONSTRAINT "Simulation_assumptionId_fkey";

-- DropForeignKey
ALTER TABLE "Simulation" DROP CONSTRAINT "Simulation_distributorId_fkey";

-- DropForeignKey
ALTER TABLE "Tariff" DROP CONSTRAINT "Tariff_distributorId_fkey";

-- DropIndex
DROP INDEX "Tariff_distributorId_idx";

-- AlterTable
ALTER TABLE "Assumption" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Distributor" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "IrradiancePoint" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Lead" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Proposal" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "RefreshToken" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Simulation" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "monthlyConsumption" SET DATA TYPE JSONB,
ALTER COLUMN "roofAzimuth" SET DATA TYPE DECIMAL(65,30),
ALTER COLUMN "roofTilt" SET DATA TYPE DECIMAL(65,30),
ALTER COLUMN "roofAvailableArea" SET DATA TYPE DECIMAL(65,30),
ALTER COLUMN "results" SET DATA TYPE JSONB;

-- AlterTable
ALTER TABLE "Tariff" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "id" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_downloadToken_key" ON "Proposal"("downloadToken");

-- CreateIndex
CREATE UNIQUE INDEX "Tariff_distributorId_subgroup_modality_effectiveFrom_key" ON "Tariff"("distributorId", "subgroup", "modality", "effectiveFrom");

-- AddForeignKey
ALTER TABLE "Tariff" ADD CONSTRAINT "Tariff_distributorId_fkey" FOREIGN KEY ("distributorId") REFERENCES "Distributor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_assumptionId_fkey" FOREIGN KEY ("assumptionId") REFERENCES "Assumption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_distributorId_fkey" FOREIGN KEY ("distributorId") REFERENCES "Distributor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_simulationId_fkey" FOREIGN KEY ("simulationId") REFERENCES "Simulation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_replacedById_fkey" FOREIGN KEY ("replacedById") REFERENCES "RefreshToken"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "IrradiancePoint_lat_lon_idx" RENAME TO "IrradiancePoint_latitude_longitude_idx";

-- RenameIndex
ALTER INDEX "Tariff_distributor_from_to_idx" RENAME TO "Tariff_distributorId_effectiveFrom_effectiveTo_idx";

-- RenameIndex
ALTER INDEX "Tariff_distributor_subgroup_modality_from_idx" RENAME TO "Tariff_distributorId_subgroup_modality_effectiveFrom_idx";
