/**
 * Importador das tarifas homologadas da ANEEL (dados abertos, licença ODbL).
 *
 * TE e TUSD vêm do conjunto "tarifas de aplicação"; o Fio B vem do conjunto
 * "componentes tarifárias" (TUSD_FioB), nunca da TUSD inteira. Os valores são
 * publicados em R$/MWh com vírgula decimal e convertidos para R$/kWh uma vez.
 * Só entra a modalidade convencional de B1 residencial e B3, sem baixa renda
 * ou outras subclasses especiais.
 */

import type { PrismaClient } from "@prisma/client";

const API = "https://dadosabertos.aneel.gov.br/api/3/action";
const TARIFF_RESOURCE = "fcf2906c-7c32-4b9b-a637-054e7a5234f4";
export const ANEEL_TARIFF_URL =
  "https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica";

/** A base não informa a UF: mapa revisado dos agentes importados. */
export const ANEEL_AGENTS: Record<string, { code: string; name: string; uf: string }> = {
  "CEMIG-D": { code: "CEMIG-MG", name: "CEMIG", uf: "MG" },
  EMR: { code: "EMR", name: "Energisa Minas Rio", uf: "MG" },
  DEMEI: { code: "DEMEI", name: "DEMEI", uf: "RS" },
  ELETROCAR: { code: "ELETROCAR", name: "Eletrocar", uf: "RS" },
  HIDROPAN: { code: "HIDROPAN", name: "Hidropan", uf: "RS" },
  MUXENERGIA: { code: "MUXENERGIA", name: "Muxenergia", uf: "RS" },
  UHENPAL: { code: "UHENPAL", name: "Uhenpal", uf: "RS" },
};

export type Subgroup = "B1" | "B3";
type Row = Record<string, string>;

export interface AneelTariff {
  agent: string;
  subgroup: Subgroup;
  te: string;
  tusd: string;
  fioB: string;
  effectiveFrom: Date;
  effectiveTo: Date;
  resolution: string;
}

/** Converte "1.234,56" R$/MWh para R$/kWh com seis casas. */
export function mwhToKwh(value: string): string {
  const number = Number(value.trim().replace(/\./g, "").replace(",", "."));
  if (!value.trim() || !Number.isFinite(number) || number < 0) {
    throw new Error(`Valor tarifário inválido: "${value}"`);
  }
  return (number / 1000).toFixed(6);
}

function isConventionalClass(subgroup: string, className: string, subclass: string): boolean {
  return subgroup === "B1"
    ? className === "Residencial" && subclass === "Residencial"
    : className === "Não se aplica" && subclass === "Não se aplica";
}

/**
 * Cruza tarifas e Fio B vigentes na data de referência. Devolve também o que
 * foi descartado, para que nenhuma lacuna passe em silêncio.
 */
export function buildTariffs(
  tariffRows: ReadonlyArray<Row>,
  fioBRows: ReadonlyArray<Row>,
  reference: Date,
): { tariffs: AneelTariff[]; skipped: string[] } {
  const day = reference.toISOString().slice(0, 10);
  const tariffs: AneelTariff[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();

  for (const row of tariffRows) {
    const agent = row["SigAgente"] ?? "";
    const subgroup = row["DscSubGrupo"] as Subgroup;
    const start = row["DatInicioVigencia"] ?? "";
    const end = row["DatFimVigencia"] ?? "";
    if (start > day || end < day) continue;
    if (row["DscUnidadeTerciaria"] !== "MWh") continue;
    if (!isConventionalClass(subgroup, row["DscClasse"] ?? "", row["DscSubClasse"] ?? "")) {
      continue;
    }
    const key = `${agent} ${subgroup}`;
    if (seen.has(key)) continue;

    const fioB = fioBRows.find(
      (c) =>
        c["SigNomeAgente"] === agent &&
        c["DscSubGrupoTarifario"] === subgroup &&
        c["DatInicioVigencia"] === start &&
        c["DscUnidade"] === "R$/MWh" &&
        isConventionalClass(
          subgroup,
          c["DscClasseConsumidor"] ?? "",
          c["DscSubClasseConsumidor"] ?? "",
        ),
    );
    if (!fioB) {
      skipped.push(`${key}: Fio B não encontrado para a vigência de ${start}`);
      continue;
    }
    seen.add(key);
    tariffs.push({
      agent,
      subgroup,
      te: mwhToKwh(row["VlrTE"] ?? ""),
      tusd: mwhToKwh(row["VlrTUSD"] ?? ""),
      fioB: mwhToKwh(fioB["VlrComponenteTarifario"] ?? ""),
      effectiveFrom: new Date(`${start}T00:00:00-03:00`),
      effectiveTo: new Date(`${end}T23:59:59-03:00`),
      resolution: row["DscREH"] ?? "",
    });
  }
  return { tariffs, skipped };
}

type Fetch = typeof fetch;

/** GET na API CKAN com tempo limite e duas novas tentativas. */
async function call(fetcher: Fetch, action: string, params: Record<string, string>) {
  const url = `${API}/${action}?${new URLSearchParams(params)}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`ANEEL respondeu ${response.status}`);
      const body = (await response.json()) as { success: boolean; result: unknown };
      if (!body.success) throw new Error("ANEEL recusou a consulta");
      return body.result;
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
}

async function search(
  fetcher: Fetch,
  resourceId: string,
  filters: Record<string, unknown>,
  sort?: string,
): Promise<Row[]> {
  const result = (await call(fetcher, "datastore_search", {
    resource_id: resourceId,
    filters: JSON.stringify(filters),
    limit: "5000",
    ...(sort ? { sort } : {}),
  })) as { records: Row[] };
  return result.records;
}

/** Baixa as tarifas vigentes e o Fio B dos agentes mapeados. */
export async function fetchAneelTariffs(
  reference: Date,
  fetcher: Fetch = fetch,
): Promise<{ tariffs: AneelTariff[]; skipped: string[] }> {
  const agents = Object.keys(ANEEL_AGENTS);
  const common = { DscBaseTarifaria: "Tarifa de Aplicação", DscModalidadeTarifaria: "Convencional" };
  const rows = await search(
    fetcher,
    TARIFF_RESOURCE,
    {
      ...common,
      SigAgente: agents,
      DscSubGrupo: ["B1", "B3"],
      DscDetalhe: "Não se aplica",
      NomPostoTarifario: "Não se aplica",
      SigAgenteAcessante: "Não se aplica",
    },
    "DatInicioVigencia desc",
  );

  // O Fio B fica em um arquivo por ano de início da vigência.
  const day = reference.toISOString().slice(0, 10);
  const years = new Set(
    rows
      .filter((r) => r["DatInicioVigencia"]! <= day && r["DatFimVigencia"]! >= day)
      .map((r) => r["DatInicioVigencia"]!.slice(0, 4)),
  );
  const dataset = (await call(fetcher, "package_show", { id: "componentes-tarifarias" })) as {
    resources: Array<{ id: string; name: string; datastore_active: boolean }>;
  };
  const fioB: Row[] = [];
  const unavailable: string[] = [];
  for (const year of years) {
    const resource = dataset.resources.find(
      (r) => r.name === `componentes-tarifarias-${year}.csv` && r.datastore_active,
    );
    if (!resource) {
      unavailable.push(`componentes de ${year} sem consulta pela API`);
      continue;
    }
    fioB.push(
      ...(await search(fetcher, resource.id, {
        ...common,
        SigNomeAgente: agents,
        DscSubGrupoTarifario: ["B1", "B3"],
        DscComponenteTarifario: "TUSD_FioB",
        DscDetalheConsumidor: "Não se aplica",
      })),
    );
  }

  const built = buildTariffs(rows, fioB, reference);
  return { tariffs: built.tariffs, skipped: [...unavailable, ...built.skipped] };
}

/** Grava as tarifas de forma idempotente, com a proveniência. */
export async function saveAneelTariffs(
  prisma: PrismaClient,
  tariffs: ReadonlyArray<AneelTariff>,
  collectedAt = new Date(),
): Promise<number> {
  for (const tariff of tariffs) {
    const agent = ANEEL_AGENTS[tariff.agent];
    if (!agent) continue;
    const distributor = await prisma.distributor.upsert({
      where: { codeANEEL: agent.code },
      update: {},
      create: { codeANEEL: agent.code, name: agent.name, uf: agent.uf },
    });
    const key = {
      distributorId: distributor.id,
      subgroup: tariff.subgroup,
      modality: "Convencional",
      effectiveFrom: tariff.effectiveFrom,
    };
    const data = {
      te: tariff.te,
      tusd: tariff.tusd,
      fioB: tariff.fioB,
      effectiveTo: tariff.effectiveTo,
      source: "ANEEL, tarifas homologadas",
      sourceUrl: ANEEL_TARIFF_URL,
      resolution: tariff.resolution,
      collectedAt,
    };
    await prisma.$transaction([
      // Uma republicação encerra a vigência anterior, sem sobreposição.
      prisma.tariff.updateMany({
        where: {
          distributorId: key.distributorId,
          subgroup: key.subgroup,
          modality: key.modality,
          effectiveFrom: { lt: key.effectiveFrom },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: key.effectiveFrom } }],
        },
        data: { effectiveTo: new Date(key.effectiveFrom.getTime() - 1000) },
      }),
      prisma.tariff.upsert({
        where: { distributorId_subgroup_modality_effectiveFrom: key },
        update: data,
        create: { ...key, ...data },
      }),
    ]);
  }
  return tariffs.length;
}

/** Sincronização completa. Uma falha de coleta mantém os dados já gravados. */
export async function syncAneelTariffs(
  prisma: PrismaClient,
  reference = new Date(),
  fetcher: Fetch = fetch,
): Promise<{ saved: number; skipped: string[] }> {
  const { tariffs, skipped } = await fetchAneelTariffs(reference, fetcher);
  return { saved: await saveAneelTariffs(prisma, tariffs, reference), skipped };
}
