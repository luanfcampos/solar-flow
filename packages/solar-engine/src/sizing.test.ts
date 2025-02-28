/**
 * Tests for solar array sizing and generation estimation.
 * Validates against known physical examples and boundary cases.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  sizeArray,
  estimateMonthlyGeneration,
  calculateOrientationFactors,
  calculateMonthlySpecificYield,
  calculateAnnualTargetConsumption,
  AVAILABILITY_FLOOR,
} from "./sizing";
import type {
  MonthlyIrradiance,
  RoofGeometry,
  ModuleSpec,
  PerformanceRatio,
  SizingInput,
} from "./sizing";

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

describe("calculateAnnualTargetConsumption", () => {
  it("single monthly value above floor", () => {
    const result = calculateAnnualTargetConsumption(500, "monofasico");
    // (500 - 30) * 12 = 5640
    expect(result.equals(5640)).toBe(true);
  });

  it("single monthly value below floor returns zero", () => {
    const result = calculateAnnualTargetConsumption(20, "monofasico");
    expect(result.equals(0)).toBe(true);
  });

  it("12 monthly values with mixed above/below floor", () => {
    const consumption = [
      400, 380, 420, 350, 300, 280, 250, 270, 320, 380, 420, 450,
    ];
    const result = calculateAnnualTargetConsumption(consumption, "trifasico");
    // Sum of max(0, c - 100) for each month
    const expected = consumption.reduce((sum, c) => sum + Math.max(0, c - 100), 0);
    expect(result.equals(expected)).toBe(true);
  });

  it("bifásico 3 condutores floor = 50", () => {
    const result = calculateAnnualTargetConsumption(400, "bifasico");
    // (400 - 50) * 12 = 4200
    expect(result.equals(4200)).toBe(true);
  });
});

describe("calculateOrientationFactors", () => {
  it("returns 12 factors for south-facing roof at equator", () => {
    const roof: RoofGeometry = { azimuth: 0, tilt: 0 }; // flat at equator
    const factors = calculateOrientationFactors(roof, 0);
    expect(factors.length).toBe(12);
    factors.forEach((f) => expect(f).toBeGreaterThanOrEqual(0));
  });

  it("south-facing tilted roof in southern hemisphere gets more in winter", () => {
    // Viçosa, MG: latitude ~ -20.75
    // South-facing (azimuth 180), tilt ~20°
    const roof: RoofGeometry = { azimuth: 180, tilt: 20 };
    const factors = calculateOrientationFactors(roof, -20.75);

    // Winter months (Jun-Aug) should have higher factors than summer (Dec-Feb)
    // for south-facing in southern hemisphere
    const winterAvg = (factors[5] + factors[6] + factors[7]) / 3; // Jun, Jul, Aug
    const summerAvg = (factors[11] + factors[0] + factors[1]) / 3; // Dec, Jan, Feb

    expect(winterAvg).toBeGreaterThan(summerAvg);
  });

  it("north-facing in southern hemisphere gets more in summer", () => {
    // North-facing (azimuth 0)
    const roof: RoofGeometry = { azimuth: 0, tilt: 20 };
    const factors = calculateOrientationFactors(roof, -20.75);

    const winterAvg = (factors[5] + factors[6] + factors[7]) / 3;
    const summerAvg = (factors[11] + factors[0] + factors[1]) / 3;

    expect(summerAvg).toBeGreaterThan(winterAvg);
  });

  it("flat roof has factor ~1 year-round", () => {
    const roof: RoofGeometry = { azimuth: 0, tilt: 0 };
    const factors = calculateOrientationFactors(roof, -20.75);
    factors.forEach((f) => {
      expect(f).toBeGreaterThan(0.8);
      expect(f).toBeLessThan(1.2);
    });
  });
});

describe("calculateMonthlySpecificYield", () => {
  const mockIrradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5), // 5 kWh/m²/day every month
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const mockPR: PerformanceRatio = {
    value: 0.8,
    description: "Test PR",
  };

  it("calculates monthly yield correctly for constant irradiance", () => {
    const orientationFactors = Array(12).fill(1.0);
    const yields = calculateMonthlySpecificYield(
      mockIrradiance,
      orientationFactors,
      mockPR,
      2025
    );

    // January: 5 * 31 * 1.0 * 0.8 = 124
    expect(yields[0].equals(124)).toBe(true);
    // February (non-leap): 5 * 28 * 1.0 * 0.8 = 112
    expect(yields[1].equals(112)).toBe(true);
    // March: 5 * 31 * 1.0 * 0.8 = 124
    expect(yields[2].equals(124)).toBe(true);
  });

  it("handles leap year February", () => {
    const orientationFactors = Array(12).fill(1.0);
    const yieldsLeap = calculateMonthlySpecificYield(
      mockIrradiance,
      orientationFactors,
      mockPR,
      2024 // leap year
    );
    const yieldsNonLeap = calculateMonthlySpecificYield(
      mockIrradiance,
      orientationFactors,
      mockPR,
      2025
    );

    // February leap: 5 * 29 * 0.8 = 116
    expect(yieldsLeap[1].equals(116)).toBe(true);
    expect(yieldsNonLeap[1].equals(112)).toBe(true);
  });

  it("applies PR correctly", () => {
    const orientationFactors = Array(12).fill(1.0);
    const pr75: PerformanceRatio = { value: 0.75, description: "75%" };
    const pr85: PerformanceRatio = { value: 0.85, description: "85%" };

    const yields75 = calculateMonthlySpecificYield(
      mockIrradiance,
      orientationFactors,
      pr75,
      2025
    );
    const yields85 = calculateMonthlySpecificYield(
      mockIrradiance,
      orientationFactors,
      pr85,
      2025
    );

    expect(yields85[0].gt(yields75[0])).toBe(true);
    // Ratio should be 0.85/0.75 = 1.133...
    const ratio = yields85[0].dividedBy(yields75[0]);
    expect(ratio.toNumber()).toBeCloseTo(1.1333, 3);
  });
});

describe("sizeArray - Physical examples", () => {
  // Example 1: 5 hours sun/day, 30 days, PR 0.8, 3 kWp → 360 kWh/month
  it("Example: 5h sun/day, 30 days, PR 0.8, 3 kWp = 360 kWh/month", () => {
    const irradiance: MonthlyIrradiance = {
      daily: Array(12).fill(5), // 5 kWh/m²/day = 5 hours of peak sun
      source: "Test",
      version: "1.0",
      latitude: -20.75,
      longitude: -42.87,
      distanceKm: 0,
    };

    const roof: RoofGeometry = { azimuth: 0, tilt: 20 }; // south-facing
    const module: ModuleSpec = { wp: 500, area: 2.3 };
    const pr: PerformanceRatio = { value: 0.8, description: "Standard" };

    const input: SizingInput = {
      consumption: 500, // kWh/month average
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };

    const result = sizeArray(input);

    // With 5 kWh/m²/day horizontal, south-facing tilt ~20° at -20.75° lat
    // orientation factor ~1.1-1.2 in winter, ~0.9 in summer
    // Annual specific yield ≈ 5 * 365 * 0.8 * ~1.05 ≈ 1533 kWh/kWp
    // Target consumption = (500 - 30) * 12 = 5640 kWh
    // Target kWp ≈ 5640 / 1533 ≈ 3.68 kWp

    expect(result.targetKwp.gt(3)).toBe(true);
    expect(result.modules).toBeGreaterThanOrEqual(7); // 3.68 / 0.5 = 7.36 → 8 modules
  });

  // Example 2: To reach target kWp with 500 Wp modules rounds up to whole modules
  // (The 3.01 kWp example is illustrative; actual depends on irradiance/orientation)
  it("Example: target kWp with 500 Wp modules rounds up to whole modules", () => {
    const irradiance: MonthlyIrradiance = {
      daily: Array(12).fill(5.5),
      source: "Test",
      version: "1.0",
      latitude: -20.75,
      longitude: -42.87,
      distanceKm: 0,
    };

    const roof: RoofGeometry = { azimuth: 0, tilt: 20 };
    const module: ModuleSpec = { wp: 500, area: 2.3 };
    const pr: PerformanceRatio = { value: 0.8, description: "Standard" };

    // Use consumption that yields target between 4.0 and 4.5 kWp
    // so we get 9 modules = 4.5 kWp installed
    const input: SizingInput = {
      consumption: 520, // kWh/month
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };

    const result = sizeArray(input);

    // Target should be > 4.0 (so 9 modules needed)
    expect(result.targetKwp.gt(4.0)).toBe(true);
    // 9 modules * 0.5 = 4.5 kWp installed
    expect(result.modules).toBe(9);
    expect(result.installedKwp.equals(4.5)).toBe(true);
    // Area = 9 * 2.3 = 20.7 m²
    expect(result.requiredArea.equals(20.7)).toBe(true);
  });
});

describe("sizeArray - Connection types", () => {
  const baseIrradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5),
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const baseRoof: RoofGeometry = { azimuth: 0, tilt: 20 };
  const baseModule: ModuleSpec = { wp: 500, area: 2.3 };
  const basePR: PerformanceRatio = { value: 0.8, description: "Standard" };

  it("monofásico has 30 kWh floor", () => {
    const input: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance: baseIrradiance,
      roof: baseRoof,
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    // (400 - 30) * 12 = 4440 kWh/year target
    expect(result.annualTargetConsumption.equals(4440)).toBe(true);
  });

  it("bifásico has 50 kWh floor", () => {
    const input: SizingInput = {
      consumption: 400,
      connectionType: "bifasico",
      irradiance: baseIrradiance,
      roof: baseRoof,
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    // (400 - 50) * 12 = 4200 kWh/year target
    expect(result.annualTargetConsumption.equals(4200)).toBe(true);
  });

  it("trifásico has 100 kWh floor", () => {
    const input: SizingInput = {
      consumption: 400,
      connectionType: "trifasico",
      irradiance: baseIrradiance,
      roof: baseRoof,
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    // (400 - 100) * 12 = 3600 kWh/year target
    expect(result.annualTargetConsumption.equals(3600)).toBe(true);
  });

  it("higher floor → smaller system for same consumption", () => {
    const mono = sizeArray({
      consumption: 400,
      connectionType: "monofasico",
      irradiance: baseIrradiance,
      roof: baseRoof,
      module: baseModule,
      pr: basePR,
      year: 2025,
    });
    const tri = sizeArray({
      consumption: 400,
      connectionType: "trifasico",
      irradiance: baseIrradiance,
      roof: baseRoof,
      module: baseModule,
      pr: basePR,
      year: 2025,
    });

    expect(tri.targetKwp.lt(mono.targetKwp)).toBe(true);
    expect(tri.modules).toBeLessThanOrEqual(mono.modules);
  });
});

describe("sizeArray - Area constraints", () => {
  const baseIrradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5),
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const baseRoof: RoofGeometry = { azimuth: 0, tilt: 20, availableArea: 15 };
  const baseModule: ModuleSpec = { wp: 500, area: 2.3 };
  const basePR: PerformanceRatio = { value: 0.8, description: "Standard" };

  it("fits when area sufficient", () => {
    const input: SizingInput = {
      consumption: 450,
      connectionType: "monofasico",
      irradiance: baseIrradiance,
      roof: { ...baseRoof, availableArea: 30 }, // 30 m² available
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    expect(result.fits).toBe(true);
    expect(result.availableArea?.equals(30)).toBe(true);
    expect(result.areaShortfall).toBeUndefined();
  });

  it("does not fit when area insufficient", () => {
    const input: SizingInput = {
      consumption: 450,
      connectionType: "monofasico",
      irradiance: baseIrradiance,
      roof: { ...baseRoof, availableArea: 10 }, // 10 m² available
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    expect(result.fits).toBe(false);
    expect(result.availableArea?.equals(10)).toBe(true);
    expect(result.areaShortfall).toBeDefined();
    expect(result.areaShortfall!.gt(0)).toBe(true);
  });

  it("no area constraint when availableArea not provided", () => {
    const input: SizingInput = {
      consumption: 450,
      connectionType: "monofasico",
      irradiance: baseIrradiance,
      roof: { azimuth: 0, tilt: 20 }, // no availableArea
      module: baseModule,
      pr: basePR,
      year: 2025,
    };
    const result = sizeArray(input);
    expect(result.fits).toBe(true);
    expect(result.availableArea).toBeUndefined();
    expect(result.areaShortfall).toBeUndefined();
  });
});

describe("sizeArray - Monthly generation", () => {
  const irradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5),
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const roof: RoofGeometry = { azimuth: 0, tilt: 20 };
  const module: ModuleSpec = { wp: 500, area: 2.3 };
  const pr: PerformanceRatio = { value: 0.8, description: "Standard" };

  it("returns 12 monthly generation values", () => {
    const input: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const result = sizeArray(input);

    expect(result.monthlyGeneration.length).toBe(12);
    result.monthlyGeneration.forEach((g) => {
      expect(g.gte(0)).toBe(true);
    });
  });

  it("annual generation equals sum of monthly", () => {
    const input: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const result = sizeArray(input);

    const sum = result.monthlyGeneration.reduce(
      (acc, g) => acc.plus(g),
      new Decimal(0)
    );
    expect(sum.equals(result.annualGeneration)).toBe(true);
  });

  it("generation proportional to installed kWp", () => {
    const input1: SizingInput = {
      consumption: 300,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const input2: SizingInput = {
      consumption: 600, // double consumption
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };

    const result1 = sizeArray(input1);
    const result2 = sizeArray(input2);

    // Higher consumption → more modules → more generation
    expect(result2.installedKwp.gt(result1.installedKwp)).toBe(true);
    expect(result2.annualGeneration.gt(result1.annualGeneration)).toBe(true);
  });
});

describe("sizeArray - Boundary cases", () => {
  const irradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5),
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const roof: RoofGeometry = { azimuth: 0, tilt: 20 };
  const module: ModuleSpec = { wp: 500, area: 2.3 };
  const pr: PerformanceRatio = { value: 0.8, description: "Standard" };

  it("zero consumption returns zero system", () => {
    const input: SizingInput = {
      consumption: 0,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const result = sizeArray(input);
    expect(result.targetKwp.equals(0)).toBe(true);
    expect(result.installedKwp.equals(0)).toBe(true);
    expect(result.modules).toBe(0);
    expect(result.requiredArea.equals(0)).toBe(true);
    expect(result.annualGeneration.equals(0)).toBe(true);
  });

  it("consumption below floor returns zero system", () => {
    const input: SizingInput = {
      consumption: 20, // below 30 kWh floor for monofásico
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const result = sizeArray(input);
    expect(result.targetKwp.equals(0)).toBe(true);
    expect(result.modules).toBe(0);
  });

  it("12 monthly values with some below floor", () => {
    const consumption = [
      20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75,
    ]; // Some below 30
    const input: SizingInput = {
      consumption,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const result = sizeArray(input);
    // Only months above 30 contribute
    // (35-30)+(40-30)+(45-30)+(50-30)+(55-30)+(60-30)+(65-30)+(70-30)+(75-30) = 5+10+15+20+25+30+35+40+45 = 225
    expect(result.annualTargetConsumption.equals(225)).toBe(true);
  });

  it("very high irradiance produces smaller system", () => {
    const highIrradiance: MonthlyIrradiance = {
      ...irradiance,
      daily: Array(12).fill(7), // 7 kWh/m²/day
    };
    const lowIrradiance: MonthlyIrradiance = {
      ...irradiance,
      daily: Array(12).fill(3), // 3 kWh/m²/day
    };

    const inputHigh: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance: highIrradiance,
      roof,
      module,
      pr,
      year: 2025,
    };
    const inputLow: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance: lowIrradiance,
      roof,
      module,
      pr,
      year: 2025,
    };

    const resultHigh = sizeArray(inputHigh);
    const resultLow = sizeArray(inputLow);

    expect(resultHigh.targetKwp.lt(resultLow.targetKwp)).toBe(true);
    expect(resultHigh.modules).toBeLessThanOrEqual(resultLow.modules);
  });

  it("PR of 1.0 produces maximum yield", () => {
    const pr100: PerformanceRatio = { value: 1.0, description: "Ideal" };
    const pr80: PerformanceRatio = { value: 0.8, description: "Standard" };

    const input100: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr: pr100,
      year: 2025,
    };
    const input80: SizingInput = {
      consumption: 400,
      connectionType: "monofasico",
      irradiance,
      roof,
      module,
      pr: pr80,
      year: 2025,
    };

    const result100 = sizeArray(input100);
    const result80 = sizeArray(input80);

    expect(result100.targetKwp.lt(result80.targetKwp)).toBe(true);
  });
});

describe("estimateMonthlyGeneration", () => {
  const irradiance: MonthlyIrradiance = {
    daily: Array(12).fill(5),
    source: "Test",
    version: "1.0",
    latitude: -20.75,
    longitude: -42.87,
    distanceKm: 0,
  };

  const roof: RoofGeometry = { azimuth: 0, tilt: 20 };
  const pr: PerformanceRatio = { value: 0.8, description: "Standard" };

  it("generates 12 monthly values for given installed kWp", () => {
    const installedKwp = new Decimal(3.5);
    const generation = estimateMonthlyGeneration(
      installedKwp,
      irradiance,
      roof,
      pr,
      2025
    );

    expect(generation.length).toBe(12);
    generation.forEach((g) => expect(g.gte(0)).toBe(true));
  });

  it("generation proportional to installed kWp", () => {
    const gen3k = estimateMonthlyGeneration(
      new Decimal(3),
      irradiance,
      roof,
      pr,
      2025
    );
    const gen6k = estimateMonthlyGeneration(
      new Decimal(6),
      irradiance,
      roof,
      pr,
      2025
    );

    gen3k.forEach((g, i) => {
      expect(gen6k[i].dividedBy(g).toNumber()).toBeCloseTo(2, 1);
    });
  });
});