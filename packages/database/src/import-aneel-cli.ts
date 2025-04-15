/** Importa as tarifas vigentes da ANEEL: `pnpm import:aneel`. */

import { PrismaClient } from "@prisma/client";
import { syncAneelTariffs } from "./aneel-importer";

const prisma = new PrismaClient();

syncAneelTariffs(prisma)
  .then(({ saved, skipped }) => {
    console.log(`Tarifas gravadas: ${saved}`);
    for (const reason of skipped) console.log(`Ignorado: ${reason}`);
  })
  .catch((err: unknown) => {
    console.error("Importação falhou; os dados anteriores foram mantidos.", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
