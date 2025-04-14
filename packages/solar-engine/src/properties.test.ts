/** Propriedades que devem valer para qualquer entrada, sob premissas fixas. */

import { Decimal } from "decimal.js";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  calculateBilling,
  calculateMonthlyEnergyBalance,
  DEFAULT_FINANCIAL_ASSUMPTIONS,
  projectInvestment,
  sizeArray,
  type MonthlyIrradiance,
} from "./index";

const irradiance: MonthlyIrradiance = {
  daily: [5.4, 5.2, 5, 4.6, 4.2, 3.9, 4.1, 4.5, 4.9, 5.1, 5.3, 5.4],
  source: "Sintética",
  version: "1",
  latitude: -20.75,
  longitude: -42.87,
  distanceKm: 0,
};
const size = (consumption: number) =>
  sizeArray({
    consumption,
    connectionType: "bifasico",
    irradiance,
    roof: { azimuth: 0, tilt: 20 },
    module: { wp: 550, area: 2.3 },
    pr: { value: 0.8, description: "Sintética" },
    year: 2025,
  });

const kwh = fc.integer({ min: 0, max: 5000 });
const year12 = fc.array(kwh, { minLength: 12, maxLength: 12 });
const ratio = fc.integer({ min: 0, max: 100 }).map((n) => n / 100);
const decimals = (values: number[]) => values.map((v) => new Decimal(v));
const tariff = (factor: number) => ({
  te: new Decimal("0.5").mul(factor),
  tusd: new Decimal("0.3").mul(factor),
  fioB: new Decimal("0.1").mul(factor),
});

describe("propriedades do motor", () => {
  it("consumo maior nunca reduz o dimensionamento", () => {
    fc.assert(
      fc.property(kwh, kwh, (a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        expect(size(high).modules).toBeGreaterThanOrEqual(size(low).modules);
      }),
    );
  });

  it("a potência instalada nunca fica abaixo da potência alvo", () => {
    fc.assert(
      fc.property(kwh, (consumption) => {
        const result = size(consumption);
        expect(result.installedKwp.gte(result.targetKwp)).toBe(true);
      }),
    );
  });

  it("o balanço de energia se conserva em todos os meses", () => {
    fc.assert(
      fc.property(year12, year12, ratio, (consumption, generation, share) => {
        const result = calculateMonthlyEnergyBalance(
          decimals(consumption),
          decimals(generation),
          share,
        );
        for (const month of result.monthly) {
          expect(month.selfConsumption.plus(month.exported).equals(month.generation)).toBe(true);
          expect(month.selfConsumption.plus(month.imported).equals(month.consumption)).toBe(true);
          expect(month.compensated.lte(month.imported)).toBe(true);
          expect(month.creditBalance.gte(0)).toBe(true);
        }
      }),
    );
  });

  it("tarifa maior não piora o retorno quando os demais custos não mudam", () => {
    fc.assert(
      fc.property(year12, year12, ratio, (consumption, generation, share) => {
        const energy = calculateMonthlyEnergyBalance(
          decimals(consumption),
          decimals(generation),
          share,
        );
        const npv = (factor: number) =>
          projectInvestment(
            size(500),
            calculateBilling(energy, tariff(factor), "bifasico", 2026).savings,
            DEFAULT_FINANCIAL_ASSUMPTIONS,
          ).npv;
        expect(npv(1.5).gte(npv(1))).toBe(true);
      }),
      { numRuns: 30 },
    );
  });
});
