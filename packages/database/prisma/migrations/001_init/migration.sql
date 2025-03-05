-- Migration: 001_init
-- CreateEnum-like via PostgreSQL native types where needed

CREATE TABLE "Distributor" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "codeANEEL" TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    uf TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "Tariff" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "distributorId" TEXT NOT NULL,
    subgroup TEXT NOT NULL,
    modality TEXT NOT NULL,
    te DECIMAL(10,6) NOT NULL,
    tusd DECIMAL(10,6) NOT NULL,
    "fioB" DECIMAL(10,6) NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    CONSTRAINT "Tariff_distributorId_fkey" FOREIGN KEY ("distributorId") REFERENCES "Distributor"(id) ON DELETE CASCADE
);

CREATE TABLE "IrradiancePoint" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    source TEXT NOT NULL,
    version TEXT NOT NULL,
    "distanceKm" DECIMAL(10,4),
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    jan DECIMAL(6,3) NOT NULL,
    feb DECIMAL(6,3) NOT NULL,
    mar DECIMAL(6,3) NOT NULL,
    apr DECIMAL(6,3) NOT NULL,
    may DECIMAL(6,3) NOT NULL,
    jun DECIMAL(6,3) NOT NULL,
    jul DECIMAL(6,3) NOT NULL,
    aug DECIMAL(6,3) NOT NULL,
    sep DECIMAL(6,3) NOT NULL,
    oct DECIMAL(6,3) NOT NULL,
    nov DECIMAL(6,3) NOT NULL,
    dec DECIMAL(6,3) NOT NULL
);

CREATE TABLE "Assumption" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    version TEXT NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT false,
    "costPerWp" DECIMAL(10,4) NOT NULL,
    "upfrontExtras" DECIMAL(12,4) NOT NULL,
    "tariffAdjustmentRate" DECIMAL(6,4) NOT NULL,
    "degradationRate" DECIMAL(6,4) NOT NULL,
    "discountRate" DECIMAL(6,4) NOT NULL,
    "omCostPercentage" DECIMAL(6,4) NOT NULL,
    "analysisYears" INTEGER NOT NULL DEFAULT 25,
    "selfConsumptionRatio" DECIMAL(5,4) NOT NULL,
    "emissionFactor" DECIMAL(8,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Simulation" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "publicId" TEXT NOT NULL UNIQUE,
    "assumptionId" TEXT NOT NULL,
    cep TEXT,
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    "distributorId" TEXT,
    "connectionType" TEXT,
    "monthlyConsumption" JSON,
    "roofAzimuth" DECIMAL(10,7),
    "roofTilt" DECIMAL(10,7),
    "roofAvailableArea" DECIMAL(10,7),
    "moduleWp" INTEGER,
    results JSON,
    "calculationVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Simulation_assumptionId_fkey" FOREIGN KEY ("assumptionId") REFERENCES "Assumption"(id),
    CONSTRAINT "Simulation_distributorId_fkey" FOREIGN KEY ("distributorId") REFERENCES "Distributor"(id)
);

CREATE TABLE "Lead" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    consent BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3),
    "consentVersion" TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    "retentionUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "Proposal" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "leadId" TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    object TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    "idempotencyKey" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Proposal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"(id) ON DELETE CASCADE
);

CREATE TABLE "User" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    "passwordHash" TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'sales',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "RefreshToken" (
    id TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL UNIQUE,
    family TEXT NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "replacedById" TEXT UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE,
    CONSTRAINT "RefreshToken_replacedById_fkey" FOREIGN KEY ("replacedById") REFERENCES "RefreshToken"(id)
);

-- Indexes
CREATE INDEX "Distributor_uf_idx" ON "Distributor"(uf);
CREATE INDEX "Distributor_codeANEEL_idx" ON "Distributor"("codeANEEL");
CREATE INDEX "Tariff_distributorId_idx" ON "Tariff"("distributorId");
CREATE INDEX "Tariff_distributor_subgroup_modality_from_idx" ON "Tariff"("distributorId", subgroup, modality, "effectiveFrom");
CREATE INDEX "Tariff_distributor_from_to_idx" ON "Tariff"("distributorId", "effectiveFrom", "effectiveTo");
CREATE INDEX "IrradiancePoint_lat_lon_idx" ON "IrradiancePoint"(latitude, longitude);
CREATE INDEX "IrradiancePoint_source_version_idx" ON "IrradiancePoint"(source, version);
CREATE INDEX "Assumption_active_idx" ON "Assumption"(active);
CREATE INDEX "Simulation_publicId_idx" ON "Simulation"("publicId");
CREATE INDEX "Simulation_createdAt_idx" ON "Simulation"("createdAt");
CREATE INDEX "Lead_email_idx" ON "Lead"(email);
CREATE INDEX "Lead_status_idx" ON "Lead"(status);
CREATE INDEX "Lead_retentionUntil_idx" ON "Lead"("retentionUntil");
CREATE INDEX "Proposal_leadId_idx" ON "Proposal"("leadId");
CREATE INDEX "Proposal_status_idx" ON "Proposal"(status);
CREATE INDEX "Proposal_idempotencyKey_idx" ON "Proposal"("idempotencyKey");
CREATE INDEX "User_email_idx" ON "User"(email);
CREATE INDEX "User_role_idx" ON "User"(role);
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE INDEX "RefreshToken_tokenHash_idx" ON "RefreshToken"("tokenHash");
CREATE INDEX "RefreshToken_family_idx" ON "RefreshToken"(family);
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");