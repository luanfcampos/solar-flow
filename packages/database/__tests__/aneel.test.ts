/** Linhas no formato da base da ANEEL, com valores fictícios. */

import { describe, expect, it } from "vitest";
import { buildTariffs, fetchAneelTariffs, mwhToKwh } from "../src/aneel-importer";

const tariff = (over: Record<string, string> = {}) => ({
  DscREH: "RESOLUÇÃO FICTÍCIA 1",
  SigAgente: "CEMIG-D",
  DatInicioVigencia: "2026-05-28",
  DatFimVigencia: "2027-05-27",
  DscSubGrupo: "B1",
  DscClasse: "Residencial",
  DscSubClasse: "Residencial",
  DscUnidadeTerciaria: "MWh",
  VlrTUSD: "1.500,50",
  VlrTE: "300,00",
  ...over,
});
const fioB = {
  SigNomeAgente: "CEMIG-D",
  DscSubGrupoTarifario: "B1",
  DatInicioVigencia: "2026-05-28",
  DscClasseConsumidor: "Residencial",
  DscSubClasseConsumidor: "Residencial",
  DscUnidade: "R$/MWh",
  VlrComponenteTarifario: "268,192959076",
};
const reference = new Date("2026-12-01");

describe("importador ANEEL", () => {
  it("converte R$/MWh com vírgula para R$/kWh", () => {
    expect(mwhToKwh("1.500,50")).toBe("1.500500");
    expect(() => mwhToKwh("")).toThrow();
  });

  it("cruza TE, TUSD e Fio B da mesma vigência", () => {
    const { tariffs, skipped } = buildTariffs([tariff()], [fioB], reference);
    expect(skipped).toEqual([]);
    expect(tariffs).toHaveLength(1);
    expect(tariffs[0]).toMatchObject({ te: "0.300000", tusd: "1.500500", fioB: "0.268193" });
  });

  it("ignora baixa renda e vigências fora da data", () => {
    const rows = [
      tariff({ DscSubClasse: "Baixa Renda" }),
      tariff({ DatInicioVigencia: "2025-05-28", DatFimVigencia: "2026-05-27" }),
    ];
    expect(buildTariffs(rows, [fioB], reference).tariffs).toEqual([]);
  });

  it("relata a distribuidora que não está no mapa", () => {
    const rows = [tariff({ SigAgente: "FICTICIA" })];
    expect(buildTariffs(rows, [fioB], reference).skipped).toEqual([
      "FICTICIA: distribuidora sem UF no mapa",
    ]);
  });

  it("relata a falta de Fio B sem inventar valor", () => {
    const { tariffs, skipped } = buildTariffs([tariff()], [], reference);
    expect(tariffs).toEqual([]);
    expect(skipped[0]).toContain("Fio B");
  });

  it("consulta o arquivo de componentes do ano da vigência", async () => {
    const fetcher = (async (url: string) => {
      const result = url.includes("package_show")
        ? { resources: [{ id: "c26", name: "componentes-tarifarias-2026.csv", datastore_active: true }] }
        : { records: url.includes("c26") ? [fioB] : [tariff()] };
      return new Response(JSON.stringify({ success: true, result }));
    }) as typeof fetch;

    const { tariffs } = await fetchAneelTariffs(reference, fetcher);
    expect(tariffs.map((t) => t.fioB)).toEqual(["0.268193"]);
  });
});
