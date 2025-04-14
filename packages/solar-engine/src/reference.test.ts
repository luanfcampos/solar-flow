/**
 * Confere o motor contra a planilha reference/casos.csv, cujos valores foram
 * calculados fora do motor (a conta de cada linha está na própria planilha).
 * Tarifa sintética: TE 0,50, TUSD 0,30 (inclui Fio B 0,10); 5 HSP; PR 0,8.
 */

import { readFileSync } from "node:fs";
import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import {
  calculateAvoidedEmissions,
  calculateBilling,
  calculateIrr,
  calculateMonthlyEnergyBalance,
  calculateMonthlySpecificYield,
  calculateNpv,
  sizeArray,
  type ConnectionType,
  type MonthlyIrradiance,
} from "./index";

const irradiance: MonthlyIrradiance = {
  daily: Array(12).fill(5),
  source: "Sintética",
  version: "1",
  latitude: -20.75,
  longitude: -42.87,
  distanceKm: 0,
};
const pr = { value: 0.8, description: "Sintética" };
const tariff = { te: new Decimal("0.5"), tusd: new Decimal("0.3"), fioB: new Decimal("0.1") };

const rows = readFileSync(new URL("../reference/casos.csv", import.meta.url), "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [name, kind, inputs, expected] = line.split(";") as [string, string, string, string];
    const values = Object.fromEntries(inputs.split("|").map((pair) => pair.split("=")));
    return { name, kind, values: values as Record<string, string>, expected: expected.split("|") };
  });

function size(v: Record<string, string>) {
  return sizeArray({
    consumption: Number(v["consumo"]),
    connectionType: v["ligacao"] as ConnectionType,
    irradiance,
    roof: {
      azimuth: 0,
      tilt: 0,
      availableArea: v["disponivel"] ? Number(v["disponivel"]) : undefined,
    },
    module: { wp: Number(v["wp"]), area: Number(v["area"]) },
    pr,
    year: 2025,
  });
}

describe("planilha de referência", () => {
  it.each(rows)("$name", ({ kind, values: v, expected }) => {
    const num = (i: number) => Number(expected[i]);
    if (kind === "geracao") {
      const yields = calculateMonthlySpecificYield(
        irradiance,
        Array(12).fill(1),
        pr,
        Number(v["ano"]),
      );
      const generation = yields[Number(v["mes"]) - 1]!.mul(Number(v["kwp"]));
      expect(generation.toNumber()).toBeCloseTo(num(0), 6);
    } else if (kind === "dimensionamento") {
      const result = size(v);
      expect(result.modules).toBe(num(0));
      expect(result.installedKwp.toNumber()).toBe(num(1));
      expect(result.requiredArea.toNumber()).toBe(num(2));
    } else if (kind === "area") {
      const result = size(v);
      expect(result.fits).toBe(expected[0] === "sim");
      expect(result.areaShortfall?.toNumber()).toBe(num(1));
    } else if (kind === "fatura") {
      const months = (value: string) => Array<Decimal>(12).fill(new Decimal(value));
      const energy = calculateMonthlyEnergyBalance(
        months(v["consumo"]!),
        months(v["geracao"]!),
        Number(v["autoconsumo"]),
      );
      const bill = calculateBilling(energy, tariff, "monofasico", Number(v["ano"]));
      expect(bill.totalBeforeCompensation.toNumber()).toBeCloseTo(num(0), 6);
      expect(bill.totalAfterCompensation.toNumber()).toBeCloseTo(num(1), 6);
    } else if (kind === "retorno") {
      const flows = v["fluxos"]!.split(",").map((f, year) => ({
        year,
        netCashFlow: new Decimal(f),
      }));
      const npv = calculateNpv(flows as never, new Decimal(v["taxa"]!));
      expect(npv.toNumber()).toBeCloseTo(num(0), 2);
      const irr = calculateIrr(flows);
      if (expected[1] === "nulo") expect(irr === null || irr.lt("-0.8")).toBe(true);
      else expect(irr!.toNumber()).toBeCloseTo(num(1), 4);
    } else {
      const avoided = calculateAvoidedEmissions(new Decimal(v["kwh"]!), new Decimal(v["fator"]!));
      expect(avoided.toNumber()).toBeCloseTo(num(0), 6);
    }
  });
});
