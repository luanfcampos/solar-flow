/**
 * Tests for the emissions model.
 * Validates against known synthetic values.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  calculateAvoidedEmissions,
  calculateAnnualEmissions,
  calculateEmissionsOverYears,
  DEFAULT_SIN_EMISSION_FACTOR,
  emissionFactorSource,
} from "./emissions";

describe("calculateAvoidedEmissions", () => {
  it("converts kWh to MWh and multiplies by factor", () => {
    // 1000 kWh = 1 MWh, factor 0.5 → 0.5 tCO₂
    const result = calculateAvoidedEmissions(new Decimal(1000), new Decimal("0.5"));
    expect(result.equals(0.5)).toBe(true);
  });

  it("handles zero energy", () => {
    const result = calculateAvoidedEmissions(new Decimal(0), new Decimal("0.5"));
    expect(result.equals(0)).toBe(true);
  });

  it("handles zero factor", () => {
    const result = calculateAvoidedEmissions(new Decimal(1000), new Decimal(0));
    expect(result.equals(0)).toBe(true);
  });

  it("scales linearly with energy", () => {
    const factor = new Decimal("0.7");
    const r1 = calculateAvoidedEmissions(new Decimal(1000), factor);
    const r2 = calculateAvoidedEmissions(new Decimal(2000), factor);
    expect(r2.equals(r1.mul(2))).toBe(true);
  });

  it("uses exact decimal arithmetic", () => {
    // 360000 Wh = 360 kWh = 0.36 MWh, factor 0.5 → 0.18 tCO₂
    const result = calculateAvoidedEmissions(new Decimal(360000), new Decimal("0.5"));
    // But input is kWh, so 360000 kWh = 360 MWh, × 0.5 = 180 tCO₂
    expect(result.equals(180)).toBe(true);
  });
});

describe("emissionFactorSource", () => {
  it("credits MCTI only for the published value", () => {
    expect(emissionFactorSource(new Decimal("0.0385"))).toBe(DEFAULT_SIN_EMISSION_FACTOR);
    expect(emissionFactorSource(new Decimal("0.106")).name).not.toContain("MCTI");
  });
});

describe("calculateAnnualEmissions", () => {
  it("returns annual and cumulative as same for single year", () => {
    const result = calculateAnnualEmissions(
      new Decimal(1000),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR
    );
    expect(result.annualAvoided.equals(0.5)).toBe(true);
    expect(result.cumulativeAvoided.equals(0.5)).toBe(true);
  });

  it("returns isCo2e false for default SIN source", () => {
    const result = calculateAnnualEmissions(
      new Decimal(1000),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR
    );
    expect(result.isCo2e).toBe(false);
  });

  it("includes source metadata", () => {
    const result = calculateAnnualEmissions(
      new Decimal(1000),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR
    );
    expect(result.source.name).toContain("MCTI");
    expect(result.source.unit).toBe("tCO₂/MWh");
    expect(result.source.year).toBe(2023);
  });

  it("includes limitation note", () => {
    const result = calculateAnnualEmissions(
      new Decimal(1000),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR
    );
    expect(result.limitation).toContain("créditos de carbono certificados");
  });
});

describe("calculateEmissionsOverYears", () => {
  it("accumulates emissions over 25 years with degradation", () => {
    const result = calculateEmissionsOverYears(
      new Decimal(3600), // first year generation kWh
      new Decimal("0.005"), // 0.5% degradation
      new Decimal("0.5"), // tCO₂/MWh
      DEFAULT_SIN_EMISSION_FACTOR,
      25
    );

    // Year 1: 3600 kWh = 3.6 MWh × 0.5 = 1.8 tCO₂
    expect(result.annualAvoided.equals(1.8)).toBe(true);

    // Cumulative should be more than annual
    expect(result.cumulativeAvoided.gt(result.annualAvoided)).toBe(true);
  });

  it("cumulative accounts for degradation", () => {
    const noDegradation = calculateEmissionsOverYears(
      new Decimal(3600),
      new Decimal(0), // no degradation
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR,
      25
    );
    const withDegradation = calculateEmissionsOverYears(
      new Decimal(3600),
      new Decimal("0.005"), // 0.5% degradation
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR,
      25
    );

    // No degradation: 1.8 × 25 = 45
    expect(noDegradation.cumulativeAvoided.equals(45)).toBe(true);

    // With degradation: less than 45
    expect(withDegradation.cumulativeAvoided.lt(45)).toBe(true);
    expect(withDegradation.cumulativeAvoided.gt(0)).toBe(true);
  });

  it("marks tCO₂e correctly based on source", () => {
    const co2eSource = {
      ...DEFAULT_SIN_EMISSION_FACTOR,
      unit: "tCO₂e/MWh",
      isCo2e: true,
    };
    const result = calculateEmissionsOverYears(
      new Decimal(1000),
      new Decimal("0.005"),
      new Decimal("0.5"),
      co2eSource,
      1
    );
    expect(result.isCo2e).toBe(true);
  });

  it("limitation mentions not certified credits", () => {
    const result = calculateEmissionsOverYears(
      new Decimal(3600),
      new Decimal("0.005"),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR,
      25
    );
    expect(result.limitation).toContain("créditos de carbono certificados");
    expect(result.limitation).toContain("fator médio");
  });

  it("handles single year", () => {
    const result = calculateEmissionsOverYears(
      new Decimal(1000),
      new Decimal("0.005"),
      new Decimal("0.5"),
      DEFAULT_SIN_EMISSION_FACTOR,
      1
    );
    expect(result.annualAvoided.equals(0.5)).toBe(true);
    expect(result.cumulativeAvoided.equals(0.5)).toBe(true);
  });
});