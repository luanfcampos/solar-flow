/**
 * Tests for the financial model.
 * Validates against known synthetic values.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  calculateTotalInvestment,
  projectInvestment,
  calculateIrr,
  calculateNpv,
  isPaybackReached,
  formatPayback,
  DEFAULT_FINANCIAL_ASSUMPTIONS,
} from "./finance";
import type { FinancialAssumptions } from "./finance";
import type { SizingResult } from "./sizing";
import type { AnnualCashFlow } from "./finance";

describe("calculateTotalInvestment", () => {
  const sizingResult: SizingResult = {
    targetKwp: new Decimal("3.01"),
    installedKwp: new Decimal("3.5"),
    modules: 7,
    requiredArea: new Decimal(16.1),
    availableArea: undefined,
    fits: true,
    annualSpecificYield: new Decimal(1500),
    monthlyGeneration: Array(12).fill(new Decimal(300)),
    annualGeneration: new Decimal(3600),
    annualTargetConsumption: new Decimal(5000),
  };

  it("calculates investment = costPerWp × Wp + extras", () => {
    const assumptions: FinancialAssumptions = {
      ...DEFAULT_FINANCIAL_ASSUMPTIONS,
      costPerWp: new Decimal("3.50"),
      upfrontExtras: new Decimal(1000),
    };
    const investment = calculateTotalInvestment(sizingResult, assumptions);
    // 3.5 kWp = 3500 Wp, 3500 × 3.50 = 12250, + 1000 = 13250
    expect(investment.equals(13250)).toBe(true);
  });

  it("uses installedKwp not targetKwp", () => {
    const assumptions: FinancialAssumptions = {
      ...DEFAULT_FINANCIAL_ASSUMPTIONS,
      costPerWp: new Decimal("2.00"),
      upfrontExtras: new Decimal(0),
    };
    const investment = calculateTotalInvestment(sizingResult, assumptions);
    // 3.5 kWp = 3500 Wp × 2.00 = 7000
    expect(investment.equals(7000)).toBe(true);
  });
});

describe("projectInvestment", () => {
  const sizingResult: SizingResult = {
    targetKwp: new Decimal("3.01"),
    installedKwp: new Decimal("3.5"),
    modules: 7,
    requiredArea: new Decimal(16.1),
    availableArea: undefined,
    fits: true,
    annualSpecificYield: new Decimal(1500),
    monthlyGeneration: Array(12).fill(new Decimal(300)),
    annualGeneration: new Decimal(3600),
    annualTargetConsumption: new Decimal(5000),
  };

  it("projects 26 cash flows (year 0 to 25)", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(1000), // first year savings
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    expect(result.cashFlows.length).toBe(26); // years 0-25
  });

  it("year 0 has negative investment", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(1000),
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    expect(result.cashFlows[0].netCashFlow.lt(0)).toBe(true);
    expect(result.cashFlows[0].year).toBe(0);
  });

  it("year 1 has positive net cash flow when savings > O&M", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(2000), // high savings
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    expect(result.cashFlows[1].netCashFlow.gt(0)).toBe(true);
  });

  it("cumulative cash flow starts negative", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(1000),
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    expect(result.cashFlows[0].cumulativeCashFlow.lt(0)).toBe(true);
  });

  it("NPV matches manual calculation for known case", () => {
    // Fluxos [-1000, 600, 600], desconto 10%, VPL = 41.32
    // We need to construct cash flows manually
    const cashFlows: AnnualCashFlow[] = [
      {
        year: 0,
        netCashFlow: new Decimal(-1000),
        generation: new Decimal(0),
        savings: new Decimal(0),
        omCost: new Decimal(0),
        cumulativeCashFlow: new Decimal(-1000),
        discountedCashFlow: new Decimal(-1000),
        cumulativeDiscountedCashFlow: new Decimal(-1000),
      },
      {
        year: 1,
        netCashFlow: new Decimal(600),
        generation: new Decimal(0),
        savings: new Decimal(600),
        omCost: new Decimal(0),
        cumulativeCashFlow: new Decimal(-400),
        discountedCashFlow: new Decimal(600).dividedBy(new Decimal("1.1")),
        cumulativeDiscountedCashFlow: new Decimal(-1000).plus(
          new Decimal(600).dividedBy(new Decimal("1.1"))
        ),
      },
      {
        year: 2,
        netCashFlow: new Decimal(600),
        generation: new Decimal(0),
        savings: new Decimal(600),
        omCost: new Decimal(0),
        cumulativeCashFlow: new Decimal(200),
        discountedCashFlow: new Decimal(600).dividedBy(new Decimal("1.21")),
        cumulativeDiscountedCashFlow: new Decimal(-1000)
          .plus(new Decimal(600).dividedBy(new Decimal("1.1")))
          .plus(new Decimal(600).dividedBy(new Decimal("1.21"))),
      },
    ];
    const npv = calculateNpv(cashFlows, new Decimal("0.10"));
    // -1000 + 600/1.1 + 600/1.21 = -1000 + 545.45 + 495.87 = 41.32
    expect(npv.toNumber()).toBeCloseTo(41.32, 2);
  });

  it("NPV is zero when discount rate equals IRR", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(1000),
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    if (result.irr !== null) {
      const npvAtIrr = calculateNpv(result.cashFlows, result.irr);
      expect(npvAtIrr.abs().lessThan(new Decimal("0.02"))).toBe(true);
    }
  });

  it("simple payback year is null when never reached", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(10), // very low savings, never pays back
      {
        ...DEFAULT_FINANCIAL_ASSUMPTIONS,
        costPerWp: new Decimal("10.00"), // very expensive
        upfrontExtras: new Decimal(100000),
      }
    );
    expect(result.simplePaybackYear).toBeNull();
  });

  it("formatPayback returns message when not reached", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(10),
      {
        ...DEFAULT_FINANCIAL_ASSUMPTIONS,
        costPerWp: new Decimal("10.00"),
        upfrontExtras: new Decimal(100000),
      }
    );
    expect(formatPayback(result)).toBe("não atingido em 25 anos");
  });

  it("formatPayback returns year when reached", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(5000), // high savings, fast payback
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    const msg = formatPayback(result);
    expect(msg).not.toBe("não atingido em 25 anos");
    expect(msg).toMatch(/\d+ anos/);
  });

  it("isPaybackReached returns false when null", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(10),
      {
        ...DEFAULT_FINANCIAL_ASSUMPTIONS,
        costPerWp: new Decimal("10.00"),
        upfrontExtras: new Decimal(100000),
      }
    );
    expect(isPaybackReached(result)).toBe(false);
  });

  it("total investment is sum of all year 0 negative flow", () => {
    const result = projectInvestment(
      sizingResult,
      new Decimal(1000),
      DEFAULT_FINANCIAL_ASSUMPTIONS
    );
    // costPerWp = 3.50, 3500 Wp = 12250, upfrontExtras = 0
    expect(result.totalInvestment.equals(12250)).toBe(true);
  });
});

describe("calculateIrr", () => {
  it("returns zero when the flows cancel out exactly, despite binary fractions", () => {
    const flows = [-0.3, 0.1, 0.2].map((v) => ({ netCashFlow: new Decimal(v) }));
    expect(calculateIrr(flows)?.toNumber()).toBe(0);
  });

  it("returns null for all positive cash flows", () => {
    const flows = [
      { year: 0, netCashFlow: new Decimal(100) },
      { year: 1, netCashFlow: new Decimal(200) },
    ];
    expect(calculateIrr(flows)).toBeNull();
  });

  it("returns null for all negative cash flows", () => {
    const flows = [
      { year: 0, netCashFlow: new Decimal(-100) },
      { year: 1, netCashFlow: new Decimal(-200) },
    ];
    expect(calculateIrr(flows)).toBeNull();
  });

  it("returns 0 when NPV at 0 is zero", () => {
    const flows = [
      { year: 0, netCashFlow: new Decimal(-100) },
      { year: 1, netCashFlow: new Decimal(100) },
    ];
    const irr = calculateIrr(flows);
    expect(irr).not.toBeNull();
    expect(irr!.equals(0)).toBe(true);
  });

  it("matches the reference example: [-1000, 600, 600] at 10% → IRR ≈ 13.07%", () => {
    const flows = [
      { year: 0, netCashFlow: new Decimal(-1000) },
      { year: 1, netCashFlow: new Decimal(600) },
      { year: 2, netCashFlow: new Decimal(600) },
    ];
    const irr = calculateIrr(flows);
    expect(irr).not.toBeNull();
    // IRR ≈ 13.07%
    expect(irr!.toNumber()).toBeCloseTo(0.1307, 2);
  });

  it("handles zero rate gracefully", () => {
    const flows = [
      { year: 0, netCashFlow: new Decimal(-100) },
      { year: 1, netCashFlow: new Decimal(50) },
      { year: 2, netCashFlow: new Decimal(60) },
    ];
    const irr = calculateIrr(flows);
    // -100 + 50 + 60 = 10 > 0, so IRR > 0
    expect(irr).not.toBeNull();
    expect(irr!.gt(0)).toBe(true);
  });
});