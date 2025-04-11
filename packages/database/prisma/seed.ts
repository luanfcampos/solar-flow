/**
 * Seed script for SolarFlow database.
 * Idempotent: safe to run multiple times.
 * Uses fixtures marked "Demonstração" for development data.
 */

import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

async function main() {
  // 1. Create distributor for Viçosa, MG (CEMIG - Companhia Energética de Minas Gerais)
  const distributor = await prisma.distributor.upsert({
    where: { codeANEEL: "CEMIG-MG" },
    update: {},
    create: {
      codeANEEL: "CEMIG-MG",
      name: "CEMIG Distribuição S.A.",
      uf: "MG",
    },
  });

  // 2. Create irradiance point near Viçosa, MG
  // Viçosa, MG coordinates: approximately -20.7587, -42.8666
  // Using demonstration fixture data from INPE/LABREN Atlas (sample)
  const irradiancePoint = await prisma.irradiancePoint.upsert({
    where: { id: "viçosa-mg-demo-001" },
    update: {},
    create: {
      id: "viçosa-mg-demo-001",
      latitude: -20.7587,
      longitude: -42.8666,
      source: "INPE/LABREN Atlas Brasileiro de Energia Solar - Demonstração",
      version: "2017",
      distanceKm: 0,
      // Doze valores mensais de irradiação (kWh/m²/dia) - Viçosa, MG (amostra de demonstração)
      jan: 5.400,
      feb: 5.200,
      mar: 5.000,
      apr: 4.600,
      may: 4.200,
      jun: 3.900,
      jul: 4.100,
      aug: 4.500,
      sep: 4.900,
      oct: 5.100,
      nov: 5.300,
      dec: 5.400,
    },
  });

  // 3. Create default assumption version
  await prisma.assumption.upsert({
    where: { version: "v1.0.0" },
    update: {},
    create: {
      version: "v1.0.0",
      active: true,
      costPerWp: 3.50, // R$/Wp
      upfrontExtras: 0,
      tariffAdjustmentRate: 0.05, // 5% ao ano
      degradationRate: 0.005, // 0,5% ao ano
      discountRate: 0.10, // 10% ao ano
      omCostPercentage: 0.01, // 1% ao ano
      analysisYears: 25,
      selfConsumptionRatio: 0.30, // 30% de autoconsumo simultâneo
      emissionFactor: 0.106, // tCO₂/MWh (fator médio SIN - MCTI)
    },
  });

  // 4. Demo users. Passwords come from the environment and are never printed;
  // without them the user is not created.
  const demoUsers = [
    { email: "vendedor@solarflow.demo", role: "sales", variable: "SEED_VENDOR_PASSWORD" },
    { email: "admin@solarflow.demo", role: "admin", variable: "SEED_ADMIN_PASSWORD" },
  ] as const;

  for (const { email, role, variable } of demoUsers) {
    const password = process.env[variable];
    if (!password || password.length < 12) {
      console.warn(`- ${email} ignorado: defina ${variable} com 12 caracteres ou mais`);
      continue;
    }
    const passwordHash = await hashPassword(password);
    await prisma.user.upsert({
      where: { email },
      update: { passwordHash },
      create: { email, passwordHash, role },
    });
  }

  console.log("Seed completed:");
  console.log(`- Distributor: ${distributor.name} (${distributor.uf})`);
  console.log(`- Irradiance point: ${irradiancePoint.source} v${irradiancePoint.version}`);
  console.log(`- Viçosa coords: ${irradiancePoint.latitude}, ${irradiancePoint.longitude}`);
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });