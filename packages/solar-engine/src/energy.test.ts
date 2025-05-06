/**
 * Tests for the energy compensation model.
 * Validates against known synthetic cases and regulatory rules.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  calculateMonthlyEnergyBalance,
  calculateBilling,
  getFioBTransitionPercentage,
  AVAILABILITY_FLOOR,
} from "./energy";
import type { TariffComponents } from "./energy";

describe("Availability floors (REN 1000 Art. 291)", () => {
  it("monofásico/bifásico 2 condutores = 30 kWh", () => {
    expect(AVAILABILITY_FLOOR.monofasico).toBe(30);
  });

  it("bifásico 3 condutores = 50 kWh", () => {
    expect(AVAILABILITY_FLOOR.bifasico).toBe(50);
  });

  it("trifásico = 100 kWh", () => {
    expect(AVAILABILITY_FLOOR.trifasico).toBe(100);
  });
});

describe("getFioBTransitionPercentage", () => {
  it("returns undefined before 2023", () => {
    expect(getFioBTransitionPercentage(2022)).toBeUndefined();
  });

  it("returns 0.15 for 2023", () => {
    expect(getFioBTransitionPercentage(2023)).toBe(0.15);
  });

  it("returns 0.30 for 2024", () => {
    expect(getFioBTransitionPercentage(2024)).toBe(0.30);
  });

  it("returns 0.45 for 2025", () => {
    expect(getFioBTransitionPercentage(2025)).toBe(0.45);
  });

  it("returns 0.60 for 2026", () => {
    expect(getFioBTransitionPercentage(2026)).toBe(0.60);
  });

  it("returns 0.75 for 2027", () => {
    expect(getFioBTransitionPercentage(2027)).toBe(0.75);
  });

  it("returns 0.90 for 2028", () => {
    expect(getFioBTransitionPercentage(2028)).toBe(0.90);
  });

  it("returns 1.0 for 2029+", () => {
    expect(getFioBTransitionPercentage(2029)).toBe(1.0);
    expect(getFioBTransitionPercentage(2030)).toBe(1.0);
  });
});

describe("calculateMonthlyEnergyBalance", () => {
  const consumption: ReadonlyArray<number> = Array(12).fill(400);
  const generation: ReadonlyArray<number> = Array(12).fill(300);

  it("returns 12 monthly balances", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3, // 30% self-consumption
    );
    expect(result.monthly.length).toBe(12);
  });

  it("self-consumption is fraction of generation", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    // selfConsumption = 300 * 0.3 = 90
    expect(result.monthly[0].selfConsumption).toBeCloseTo(90, 9);
  });

  it("exported = generation - selfConsumption", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    // exported = 300 - 90 = 210
    expect(result.monthly[0].exported).toBeCloseTo(210, 9);
  });

  it("imported = consumption - selfConsumption", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    // imported = 400 - 90 = 310
    expect(result.monthly[0].imported).toBeCloseTo(310, 9);
  });

  it("consumption below self-consumption yields zero import", () => {
    const highGen: ReadonlyArray<number> = Array(12).fill(500);
    const result = calculateMonthlyEnergyBalance(
      consumption,
      highGen,
      0.9, // 90% self-consumption = 450
    );
    // imported = 400 - 450 = negative → 0
    expect(result.monthly[0].imported).toBeCloseTo(0, 9);
  });

  it("credits accumulate when exported > imported", () => {
    const highGen: ReadonlyArray<number> = Array(12).fill(500);
    const result = calculateMonthlyEnergyBalance(
      consumption,
      highGen,
      0.3, // selfConsumption = 150, exported = 350, imported = 250
    );
    // exportado 350 abate os 250 importados no próprio mês; sobram 100
    expect(result.monthly[0].compensated).toBeCloseTo(250, 9);
    expect(result.monthly[0].creditBalance).toBeCloseTo(100, 9);
  });

  it("credits are used to offset imported energy", () => {
    // First month: build credits, second month: use them
    const genMonth1 = 500; // lots of export
    const genMonth2 = 100; // little generation, need credits
    const cons: ReadonlyArray<number> = [
      400,
      400,
      ...Array(10).fill(400),
    ];
    const gen: ReadonlyArray<number> = [
      genMonth1,
      genMonth2,
      ...Array(10).fill(400),
    ];
    const result = calculateMonthlyEnergyBalance(cons, gen, 0.3);

    // Month 0: exported=350, imported=250, saldo 100
    expect(result.monthly[0].creditBalance).toBeCloseTo(100, 9);

    // Month 1: exported=70, imported=370; usa 70 do mês e 100 de saldo
    expect(result.monthly[1].compensated).toBeCloseTo(170, 9);
    expect(result.monthly[1].creditBalance).toBeCloseTo(0, 9);
  });

  it("credits expire after creditExpiryMonths", () => {
    const cons: ReadonlyArray<number> = Array(12).fill(400);
    const gen: ReadonlyArray<number> = Array(12).fill(500);
    // creditExpiryMonths = 1 means credits expire next month
    const result = calculateMonthlyEnergyBalance(
      cons,
      gen,
      0.3,
      1 // expire after 1 month
    );

    // Month 0: saldo 100, que expira no mês seguinte
    expect(result.monthly[0].creditBalance).toBeCloseTo(100, 9);
    expect(result.monthly[1].creditsExpired).toBeCloseTo(100, 9);
  });

  it("totalBilled = totalImported - totalCompensated", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    const totalCompensated = result.monthly.reduce(
      (sum, m) => sum + m.compensated,
      0
    );
    expect(result.totalBilled).toBeCloseTo(result.totalImported - totalCompensated, 9);
  });

  it("throws on wrong array length", () => {
    expect(() =>
      calculateMonthlyEnergyBalance(
        [400],
        generation,
        0.3
      )
    ).toThrow();
  });

  it("throws on invalid selfConsumptionRatio", () => {
    expect(() =>
      calculateMonthlyEnergyBalance(
        consumption,
        generation,
        1.5
      )
    ).toThrow();
  });
});

describe("calculateBilling", () => {
  // TE 0,50; TUSD 0,30 (inclui Fio B 0,10); piso 30 kWh; 2025 cobra 45% do Fio B.
  const tariff: TariffComponents = {
    te: new Decimal("0.50"),
    tusd: new Decimal("0.30"),
    fioB: new Decimal("0.10"),
  };
  const bill = (consumption: number, generation: number, ratio: number, year = 2025) =>
    calculateBilling(
      calculateMonthlyEnergyBalance(
        Array(12).fill(consumption),
        Array(12).fill(generation),
        ratio
      ),
      tariff,
      "monofasico",
      year
    );

  it("charges net energy plus the Fio B share on compensated energy", () => {
    // mês: autoconsumo 60, exportado 140, importado 240, faturado 100
    // 100 × 0,80 + 140 × 0,045 = 86,30; sem geração 240,00
    const result = bill(300, 200, 0.3);
    expect(result.totalAfterCompensation.equals(86.3 * 12)).toBe(true);
    expect(result.totalBeforeCompensation.equals(240 * 12)).toBe(true);
    expect(result.fioBCharge.equals(6.3 * 12)).toBe(true);
    expect(result.savings.equals("1844.4")).toBe(true);
  });

  it("counts self-consumed energy as savings", () => {
    const result = bill(300, 300, 1);
    expect(result.availabilityApplied).toBe(true);
    expect(result.savings.equals(216 * 12)).toBe(true);
  });

  it("applies the floor every month, even with no consumption", () => {
    const result = bill(0, 0, 0.3);
    expect(result.totalAfterCompensation.equals(24 * 12)).toBe(true);
    expect(result.savings.equals(0)).toBe(true);
  });

  it("raises the Fio B share over the transition years", () => {
    // 2028: 100 × 0,80 + 140 × 0,09 = 92,60
    expect(bill(300, 200, 0.3, 2028).totalAfterCompensation.equals("1111.2")).toBe(true);
  });

  it("keeps the cent when the annual bill falls on a rounding tie", () => {
    // 100,01 + 11 × 200,10 = 2.301,11 kWh; × 0,50 = 1.150,555, arredondado para cima
    const consumption = [100.01, ...Array<number>(11).fill(200.1)];
    const result = calculateBilling(
      calculateMonthlyEnergyBalance(consumption, Array(12).fill(0), 0.3),
      { te: new Decimal("0.5"), tusd: new Decimal(0), fioB: new Decimal(0) },
      "monofasico",
      2025
    );
    expect(result.totalBeforeCompensation.toFixed(2)).toBe("1150.56");
  });
});
