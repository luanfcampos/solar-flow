/**
 * Financial model for solar investment.
 * Implements investment at time zero, 25-year cash flow, payback, NPV, IRR.
 * Uses Decimal for monetary calculations with explicit rounding criteria.
 */

import { Decimal } from "decimal.js";
import type { SizingResult } from "./types";

/** Financial assumptions for the simulation */
export interface FinancialAssumptions {
  /** Cost per Wp installed (R$/Wp) */
  costPerWp: Decimal;
  /** Additional upfront costs (R$) - inverters, installation, etc. */
  upfrontExtras: Decimal;
  /** Annual tariff adjustment rate (e.g., 0.05 for 5%) */
  tariffAdjustmentRate: Decimal;
  /** Module degradation rate per year (e.g., 0.005 for 0.5%) */
  degradationRate: Decimal;
  /** Discount rate for NPV (e.g., 0.10 for 10%) */
  discountRate: Decimal;
  /** Analysis period in years (default: 25) */
  analysisYears: number;
  /** O&M cost as percentage of system cost per year (e.g., 0.01 for 1%) */
  omCostPercentage: Decimal;
  /** Electricity price escalation included in tariffAdjustmentRate? */
  includeTariffEscalation: boolean;
}

/** Default financial assumptions */
export const DEFAULT_FINANCIAL_ASSUMPTIONS: FinancialAssumptions = {
  costPerWp: new Decimal("3.50"), // R$/Wp
  upfrontExtras: new Decimal(0),
  tariffAdjustmentRate: new Decimal("0.05"), // 5% per year
  degradationRate: new Decimal("0.005"), // 0.5% per year
  discountRate: new Decimal("0.10"), // 10% per year
  analysisYears: 25,
  omCostPercentage: new Decimal("0.01"), // 1% per year
  includeTariffEscalation: true,
};

/** Result of a single year's cash flow */
export interface AnnualCashFlow {
  /** Year index (0 = installation year) */
  year: number;
  /** Generation in that year (kWh), after degradation */
  generation: Decimal;
  /** Savings from avoided energy purchase (R$) */
  savings: Decimal;
  /** O&M cost (R$) */
  omCost: Decimal;
  /** Net cash flow for the year (R$) */
  netCashFlow: Decimal;
  /** Cumulative cash flow (R$) */
  cumulativeCashFlow: Decimal;
  /** Discounted cash flow (R$) */
  discountedCashFlow: Decimal;
  /** Cumulative discounted cash flow (R$) */
  cumulativeDiscountedCashFlow: Decimal;
}

/** Result of investment projection over 25 years */
export interface InvestmentProjection {
  /** Total upfront investment (R$) */
  totalInvestment: Decimal;
  /** Installed power in kWp */
  installedKwp: Decimal;
  /** Cost per Wp (R$/Wp) */
  costPerWp: Decimal;
  /** Annual cash flows */
  cashFlows: ReadonlyArray<AnnualCashFlow>;
  /** Simple payback year (first year cumulative >= 0), or null if not reached */
  simplePaybackYear: number | null;
  /** Discounted payback year, or null if not reached */
  discountedPaybackYear: number | null;
  /** Net Present Value (R$) */
  npv: Decimal;
  /** Internal Rate of Return (as decimal, e.g., 0.1307 for 13.07%), or null */
  irr: Decimal | null;
  /** Total savings over analysis period (R$) */
  totalSavings: Decimal;
  /** Total O&M costs over analysis period (R$) */
  totalOmCosts: Decimal;
}

/**
 * Calculates the total upfront investment.
 * investment = costPerWp × WpInstalled + upfrontExtras
 *
 * @param sizingResult - Sizing result with installed kWp
 * @param assumptions - Financial assumptions
 * @returns Total investment in R$
 */
export function calculateTotalInvestment(
  sizingResult: SizingResult,
  assumptions: FinancialAssumptions
): Decimal {
  const wpInstalled = sizingResult.installedKwp.mul(1000); // kWp to Wp
  return wpInstalled.mul(assumptions.costPerWp).plus(assumptions.upfrontExtras);
}

/**
 * Projects the investment over 25 years.
 * Models generation degradation, tariff escalation, O&M costs.
 *
 * @param sizingResult - Sizing result
 * @param savings - Savings in year 1 (R$), or one value per year already
 *   reflecting degradation and tariff rules, before tariff escalation
 * @param assumptions - Financial assumptions
 * @returns Investment projection
 */
export function projectInvestment(
  sizingResult: SizingResult,
  savings: Decimal | ReadonlyArray<Decimal>,
  assumptions: FinancialAssumptions
): InvestmentProjection {
  const totalInvestment = calculateTotalInvestment(sizingResult, assumptions);
  const years = assumptions.analysisYears;
  const cashFlows: AnnualCashFlow[] = [];

  let cumulativeCashFlow = totalInvestment.negated(); // Year 0: negative investment
  let cumulativeDiscountedCashFlow = totalInvestment.negated();
  let totalSavings = new Decimal(0);
  let totalOmCosts = new Decimal(0);

  let simplePaybackYear: number | null = null;
  let discountedPaybackYear: number | null = null;

  const degradationRate = assumptions.degradationRate;
  const tariffRate = assumptions.tariffAdjustmentRate;
  const discountRate = assumptions.discountRate;
  const omPercentage = assumptions.omCostPercentage;

  // Year 0: installation (negative cash flow)
  cashFlows.push({
    year: 0,
    generation: new Decimal(0),
    savings: new Decimal(0),
    omCost: new Decimal(0),
    netCashFlow: totalInvestment.negated(),
    cumulativeCashFlow: cumulativeCashFlow,
    discountedCashFlow: totalInvestment.negated(),
    cumulativeDiscountedCashFlow: cumulativeDiscountedCashFlow,
  });

  for (let year = 1; year <= years; year++) {
    // Generation degrades each year: gen_year1 × (1 - degradation)^(year-1)
    const degradationFactor = new Decimal(1).minus(degradationRate).pow(year - 1);
    // We don't have year-1 generation here; we'll scale savings instead
    // Savings degrades similarly: firstYearSavings × (1 - degradation)^(year-1)
    const generationFactor = degradationFactor;

    // Tariff escalation: savings increase with tariff adjustment
    const tariffFactor = assumptions.includeTariffEscalation
      ? new Decimal(1).plus(tariffRate).pow(year - 1)
      : new Decimal(1);

    const baseSavings = Array.isArray(savings)
      ? (savings[year - 1] ?? new Decimal(0))
      : (savings as Decimal).mul(generationFactor);
    const yearSavings = baseSavings.mul(tariffFactor);

    // O&M cost: percentage of system cost per year
    const omCost = totalInvestment.mul(omPercentage);

    const netCashFlow = yearSavings.minus(omCost);

    cumulativeCashFlow = cumulativeCashFlow.plus(netCashFlow);

    // Discounted cash flow: CF / (1 + discountRate)^year
    const discountFactor = new Decimal(1).plus(discountRate).pow(year);
    const discountedCashFlow = netCashFlow.dividedBy(discountFactor);
    cumulativeDiscountedCashFlow = cumulativeDiscountedCashFlow.plus(discountedCashFlow);

    totalSavings = totalSavings.plus(yearSavings);
    totalOmCosts = totalOmCosts.plus(omCost);

    if (simplePaybackYear === null && cumulativeCashFlow.gte(0)) {
      simplePaybackYear = year;
    }
    if (discountedPaybackYear === null && cumulativeDiscountedCashFlow.gte(0)) {
      discountedPaybackYear = year;
    }

    cashFlows.push({
      year,
      generation: new Decimal(0), // placeholder; actual generation in kWh not tracked here
      savings: yearSavings,
      omCost,
      netCashFlow,
      cumulativeCashFlow,
      discountedCashFlow,
      cumulativeDiscountedCashFlow,
    });
  }

  const npv = cumulativeDiscountedCashFlow;
  const irr = calculateIrr(cashFlows);

  return {
    totalInvestment,
    installedKwp: sizingResult.installedKwp,
    costPerWp: assumptions.costPerWp,
    cashFlows,
    simplePaybackYear,
    discountedPaybackYear,
    npv,
    irr,
    totalSavings,
    totalOmCosts,
  };
}

/**
 * Calculates the Internal Rate of Return (IRR) using the bisection method.
 * Returns null if no valid IRR exists (no sign change, multiple roots, etc.)
 *
 * @param cashFlows - Annual cash flows (year 0 is investment)
 * @returns IRR as a decimal (e.g., 0.1307) or null
 */
export function calculateIrr(
  cashFlows: ReadonlyArray<{ netCashFlow: Decimal }>
): Decimal | null {
  const flows = cashFlows.map((cf) => cf.netCashFlow);

  // NPV at rate r, by Horner's rule. The rate is not money and only the sign
  // and the size of the result steer the search, so plain numbers are enough
  // and much cheaper than Decimal powers.
  const values = flows.map((f) => f.toNumber());
  const npvAt = (r: number): number =>
    values.reduceRight((npv, flow) => npv / (1 + r) + flow, 0);

  // Check for sign change: need at least one positive and one negative flow
  const hasPositive = flows.some((f) => f.gt(0));
  const hasNegative = flows.some((f) => f.lt(0));
  if (!hasPositive || !hasNegative) return null;

  // Check if IRR = 0 is a solution, summed in Decimal to stay exact
  if (flows.reduce((sum, f) => sum.plus(f), new Decimal(0)).isZero()) {
    return new Decimal(0);
  }

  // Bisection method between -0.99 and 5.0 (IRR between -99% and 500%)
  let low = -0.99;
  let high = 5.0;
  let npvLow = npvAt(low);
  let npvHigh = npvAt(high);

  // If same sign at bounds, no IRR in range
  if (npvLow > 0 && npvHigh > 0) return null;
  if (npvLow < 0 && npvHigh < 0) return null;

  let mid = 0;
  let npvMid = 0;

  for (let iter = 0; iter < 100; iter++) {
    mid = (low + high) / 2;
    npvMid = npvAt(mid);

    if (Math.abs(npvMid) < 0.01) break;

    if ((npvLow > 0 && npvMid > 0) || (npvLow < 0 && npvMid < 0)) {
      low = mid;
      npvLow = npvMid;
    } else {
      high = mid;
      npvHigh = npvMid;
    }
  }

  return new Decimal(mid);
}

/**
 * Calculates NPV given cash flows and discount rate.
 *
 * @param cashFlows - Annual cash flows
 * @param discountRate - Discount rate (decimal)
 * @returns NPV in R$
 */
export function calculateNpv(
  cashFlows: ReadonlyArray<AnnualCashFlow>,
  discountRate: Decimal
): Decimal {
  let npv = new Decimal(0);
  for (const cf of cashFlows) {
    const discountFactor = new Decimal(1).plus(discountRate).pow(cf.year);
    npv = npv.plus(cf.netCashFlow.dividedBy(discountFactor));
  }
  return npv;
}

/**
 * Determines if payback is reached within the analysis period.
 *
 * @param projection - Investment projection
 * @returns true if simple payback was reached
 */
export function isPaybackReached(projection: InvestmentProjection): boolean {
  return projection.simplePaybackYear !== null;
}

/**
 * Formats the payback result message.
 *
 * @param projection - Investment projection
 * @returns "X anos" or "não atingido em 25 anos"
 */
export function formatPayback(projection: InvestmentProjection): string {
  if (projection.simplePaybackYear === null) {
    return "não atingido em 25 anos";
  }
  return `${projection.simplePaybackYear} anos`;
}