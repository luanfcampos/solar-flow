/** Importa a grade do atlas: `pnpm import:labren caminho/global_horizontal_means.csv`. */

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";
import { LABREN_SOURCE, LABREN_VERSION, parseLabrenCsv } from "./labren-csv";

const file = process.argv[2];
if (!file) {
  console.error("Informe o caminho do CSV baixado do atlas.");
  process.exit(1);
}

const records = parseLabrenCsv(readFileSync(file, "utf8"));
const prisma = new PrismaClient();

// Em lotes, e sem duplicar pontos já importados.
async function run(): Promise<void> {
  let imported = 0;
  for (let start = 0; start < records.length; start += 1000) {
    const { count } = await prisma.irradiancePoint.createMany({
      data: records.slice(start, start + 1000).map((record) => ({
        ...record,
        id: `labren-${LABREN_VERSION}-${record.latitude.toFixed(4)}-${record.longitude.toFixed(4)}`,
        source: LABREN_SOURCE,
        version: LABREN_VERSION,
      })),
      skipDuplicates: true,
    });
    imported += count;
  }
  console.log(`Pontos gravados: ${imported}; já existentes: ${records.length - imported}`);
}

run()
  .catch((err: unknown) => {
    console.error("Importação falhou:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
