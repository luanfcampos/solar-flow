/**
 * Avoided emissions model.
 * Uses the SIN (Sistema Interligado Nacional) emission factor from MCTI.
 * If factor is in tCO₂/MWh: emissions = (energy_kWh / 1000) × factor.
 * Only labels tCO₂e when the source supports that unit.
 */

import { Decimal } from "decimal.js";

/** Emission factor source metadata */
export interface EmissionFactorSource {
  /** Source name (e.g., "MCTI") */
  name: string;
  /** URL of the source */
  url: string;
  /** Year of the factor */
  year: number;
  /** Unit of the factor (e.g., "tCO₂/MWh", "tCO₂e/MWh") */
  unit: string;
  /** Methodology description */
  methodology: string;
  /** Is this tCO₂e (equivalent) or just tCO₂? */
  isCo2e: boolean;
  /** Data collection date */
  collectionDate: string;
  /** Version of the source data */
  version: string;
}

/**
 * Demonstration value for the SIN emission factor. It has not been checked
 * against a published MCTI series, so no reference year or method is claimed.
 */
export const DEFAULT_SIN_EMISSION_FACTOR: EmissionFactorSource = {
  name: "Demonstração - fator de emissão do SIN não conferido",
  url: "https://www.gov.br/mcti/pt-br",
  year: 2025,
  unit: "tCO₂/MWh",
  methodology: "Valor ilustrativo; substituir pela série publicada pelo MCTI",
  isCo2e: false,
  collectionDate: "2025-01-01",
  version: "1.0",
};

/** Result of emissions calculation */
export interface EmissionsResult {
  /** Energy from grid replaced (kWh) */
  energyReplaced: Decimal;
  /** Emission factor used (tCO₂/MWh or tCO₂e/MWh) */
  emissionFactor: Decimal;
  /** Source of the factor */
  source: EmissionFactorSource;
  /** Annual avoided emissions (tCO₂ or tCO₂e) */
  annualAvoided: Decimal;
  /** Cumulative avoided emissions over 25 years (tCO₂ or tCO₂e) */
  cumulativeAvoided: Decimal;
  /** Is the result in tCO₂e (equivalent) or just tCO₂? */
  isCo2e: boolean;
  /** Limitation note */
  limitation: string;
}

/**
 * Calculates avoided emissions from solar generation.
 * If factor is in tCO₂/MWh: emissions = (energy_kWh / 1000) × factor.
 *
 * @param energyKwh - Energy generated (kWh) that replaces grid energy
 * @param factor - Emission factor (tCO₂/MWh)
 * @returns Avoided emissions in tCO₂
 */
export function calculateAvoidedEmissions(
  energyKwh: Decimal,
  factor: Decimal
): Decimal {
  // Convert kWh to MWh: divide by 1000
  const energyMwh = energyKwh.dividedBy(1000);
  return energyMwh.mul(factor);
}

/**
 * Calculates annual and cumulative avoided emissions over 25 years.
 * Accounts for module degradation.
 *
 * @param annualGeneration - First year generation (kWh)
 * @param degradationRate - Annual degradation rate (decimal)
 * @param emissionFactor - Emission factor (tCO₂/MWh)
 * @param source - Source metadata
 * @param years - Number of years (default: 25)
 * @returns Emissions result
 */
export function calculateEmissionsOverYears(
  annualGeneration: Decimal,
  degradationRate: Decimal,
  emissionFactor: Decimal,
  source: EmissionFactorSource,
  years = 25
): EmissionsResult {
  let cumulative = new Decimal(0);
  let annualAvoided = new Decimal(0);

  for (let year = 0; year < years; year++) {
    const degradationFactor = new Decimal(1).minus(degradationRate).pow(year);
    const yearGeneration = annualGeneration.mul(degradationFactor);
    const yearEmissions = calculateAvoidedEmissions(yearGeneration, emissionFactor);
    cumulative = cumulative.plus(yearEmissions);
    if (year === 0) annualAvoided = yearEmissions;
  }

  const limitation =
    "Estimativa educacional baseada no fator médio de emissão do SIN. " +
    "Não representa geração de créditos de carbono certificados. " +
    "O fator médio pode não refletir a margem de emissão evitada no horário da geração.";

  return {
    energyReplaced: annualGeneration,
    emissionFactor,
    source,
    annualAvoided: annualAvoided,
    cumulativeAvoided: cumulative,
    isCo2e: source.isCo2e,
    limitation,
  };
}

/**
 * Creates an emissions result for a single year.
 *
 * @param energyKwh - Energy generated in kWh
 * @param factor - Emission factor
 * @param source - Source metadata
 * @returns Emissions result
 */
export function calculateAnnualEmissions(
  energyKwh: Decimal,
  factor: Decimal,
  source: EmissionFactorSource
): EmissionsResult {
  const annualAvoided = calculateAvoidedEmissions(energyKwh, factor);
  return {
    energyReplaced: energyKwh,
    emissionFactor: factor,
    source,
    annualAvoided,
    cumulativeAvoided: annualAvoided,
    isCo2e: source.isCo2e,
    limitation:
      "Estimativa educacional baseada no fator médio de emissão do SIN. " +
      "Não representa geração de créditos de carbono certificados.",
  };
}