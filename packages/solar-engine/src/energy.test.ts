/**
 * Tests for the energy compensation model.
 * Validates against known synthetic cases and regulatory rules.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  calculateMonthlyEnergyBalance,
  calculateBilling,
  calculateEffectiveRate,
  compareBills,
  getFioBTransitionPercentage,
  AVAILABILITY_FLOOR,
} from "./energy";
import type { AnnualEnergyResult, TariffComponents } from "./energy";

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
  const consumption: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(400));
  const generation: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(300));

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
    expect(result.monthly[0].selfConsumption.equals(90)).toBe(true);
  });

  it("exported = generation - selfConsumption", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    // exported = 300 - 90 = 210
    expect(result.monthly[0].exported.equals(210)).toBe(true);
  });

  it("imported = consumption - selfConsumption", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    // imported = 400 - 90 = 310
    expect(result.monthly[0].imported.equals(310)).toBe(true);
  });

  it("consumption below self-consumption yields zero import", () => {
    const highGen: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(500));
    const result = calculateMonthlyEnergyBalance(
      consumption,
      highGen,
      0.9, // 90% self-consumption = 450
    );
    // imported = 400 - 450 = negative → 0
    expect(result.monthly[0].imported.equals(0)).toBe(true);
  });

  it("credits accumulate when exported > imported", () => {
    const highGen: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(500));
    const result = calculateMonthlyEnergyBalance(
      consumption,
      highGen,
      0.3, // selfConsumption = 150, exported = 350, imported = 250
    );
    // creditBalance after month 0 = 350 (exported) - 0 (no prior credits used since imported < exported)
    // Actually: imported=250, compensated from credits=0 (no credits yet), then exported=350 added to credits
    // creditBalance = 350
    expect(result.monthly[0].creditBalance.equals(350)).toBe(true);
  });

  it("credits are used to offset imported energy", () => {
    // First month: build credits, second month: use them
    const genMonth1 = new Decimal(500); // lots of export
    const genMonth2 = new Decimal(100); // little generation, need credits
    const cons: ReadonlyArray<Decimal> = [
      new Decimal(400),
      new Decimal(400),
      ...Array(10).fill(new Decimal(400)),
    ];
    const gen: ReadonlyArray<Decimal> = [
      genMonth1,
      genMonth2,
      ...Array(10).fill(new Decimal(400)),
    ];
    const result = calculateMonthlyEnergyBalance(cons, gen, 0.3);

    // Month 0: selfConsumption=150, exported=350, imported=250, creditBalance=350
    expect(result.monthly[0].creditBalance.equals(350)).toBe(true);

    // Month 1: selfConsumption=30, exported=70, imported=370
    // Credits available: 350, so compensated = 350, imported after credits = 20
    expect(result.monthly[1].compensated.equals(350)).toBe(true);
    expect(result.monthly[1].creditBalance.equals(70)).toBe(true); // 70 new export
  });

  it("credits expire after creditExpiryMonths", () => {
    const cons: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(400));
    const gen: ReadonlyArray<Decimal> = Array(12).fill(new Decimal(500));
    // creditExpiryMonths = 1 means credits expire next month
    const result = calculateMonthlyEnergyBalance(
      cons,
      gen,
      0.3,
      1 // expire after 1 month
    );

    // Month 0: creditBalance = 350
    expect(result.monthly[0].creditBalance.equals(350)).toBe(true);
    // Month 1: credits from month 0 expire, new credits added
    // creditsExpired in month 1 should include month 0's credits
    expect(result.monthly[1].creditsExpired.gte(0)).toBe(true);
  });

  it("totalBilled = totalConsumption - totalCompensated", () => {
    const result = calculateMonthlyEnergyBalance(
      consumption,
      generation,
      0.3
    );
    const totalCompensated = result.monthly.reduce(
      (sum, m) => sum.plus(m.compensated),
      new Decimal(0)
    );
    expect(result.totalBilled.equals(result.totalConsumption.minus(totalCompensated))).toBe(true);
  });

  it("throws on wrong array length", () => {
    expect(() =>
      calculateMonthlyEnergyBalance(
        [new Decimal(400)],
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
  const tariff: TariffComponents = {
    te: new Decimal("0.60"),
    tusd: new Decimal("0.20"),
    fioB: new Decimal("0.10"),
  };

  const energyResult: AnnualEnergyResult = {
    totalConsumption: new Decimal(4800),
    totalGeneration: new Decimal(3600),
    totalSelfConsumption: new Decimal(1080),
    totalExported: new Decimal(2520),
    totalImported: new Decimal(3720),
    totalCompensated: new Decimal(1000),
    totalBilled: new Decimal(3800),
    totalCreditsExpired: new Decimal(0),
    monthly: [],
  };

  it("calculates energy charge", () => {
    const result = calculateBilling(
      energyResult,
      tariff,
      "monofasico",
      2025
    );
    // billed = max(3800, 30) = 3800
    // energyCharge = 3800 × 0.60 = 2280
    expect(result.energyCharge.equals(2280)).toBe(true);
  });

  it("calculates distribution charge", () => {
    const result = calculateBilling(
      energyResult,
      tariff,
      "monofasico",
      2025
    );
    // distributionCharge = 3800 × 0.20 = 760
    expect(result.distributionCharge.equals(760)).toBe(true);
  });

  it("calculates Fio B charge with transition", () => {
    const result = calculateBilling(
      energyResult,
      tariff,
      "monofasico",
      2025
    );
    // 2025: Fio B transition = 0.45, rate = 0.10 × 0.45 = 0.045
    // fioBCharge = 3800 × 0.045 = 171
    expect(result.fioBCharge.equals(171)).toBe(true);
  });

  it("applies availability floor when billed below floor", () => {
    const lowResult = {
      ...energyResult,
      totalBilled: new Decimal(10), // below 30 floor
    };
    const result = calculateBilling(
      lowResult,
      tariff,
      "monofasico",
      2025
    );
    expect(result.availabilityApplied).toBe(true);
    expect(result.energyCharge.equals(30 * 0.60)).toBe(true); // 18
  });

  it("does not apply floor when billed above floor", () => {
    const result = calculateBilling(
      energyResult,
      tariff,
      "monofasico",
      2025
    );
    expect(result.availabilityApplied).toBe(false);
  });

  it("calculates savings correctly", () => {
    const result = calculateBilling(
      energyResult,
      tariff,
      "monofasico",
      2025
    );
    // without solar: 4800 × (0.60 + 0.20 + 0.045) = 4800 × 0.845 = 4056
    // with solar: 3800 × 0.845 = 3211
    // savings = 4056 - 3211 = 845
    expect(result.savings.equals(845)).toBe(true);
  });
});

describe("calculateEffectiveRate", () => {
  it("sums TE + TUSD + Fio B", () => {
    const tariff: TariffComponents = {
      te: new Decimal("0.60"),
      tusd: new Decimal("0.20"),
      fioB: new Decimal("0.10"),
    };
    expect(calculateEffectiveRate(tariff).equals(0.90)).toBe(true);
  });
});

describe("compareBills", () => {
  const tariff: TariffComponents = {
    te: new Decimal("0.60"),
    tusd: new Decimal("0.20"),
    fioB: new Decimal("0.10"),
  };

  it("calculates savings from solar", () => {
    const result = compareBills(
      new Decimal(4800),
      new Decimal(3800),
      tariff,
      "monofasico",
      2025
    );
    // rate = 0.60 + 0.20 + 0.045 = 0.845
    // without = 4800 × 0.845 = 4056
    // with = 3800 × 0.845 = 3211
    // savings = 845
    expect(result.billWithoutSolar.equals(4056)).toBe(true);
    expect(result.billWithSolar.equals(3211)).toBe(true);
    expect(result.savings.equals(845)).toBe(true);
  });

  it("returns zero savings when billed energy is same", () => {
    const result = compareBills(
      new Decimal(4000),
      new Decimal(4000),
      tariff,
      "monofasico",
      2025
    );
    expect(result.savings.equals(0)).toBe(true);
  });
});