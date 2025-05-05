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
  /** URL of the source, when it was published */
  url?: string;
  /** Year of the factor, when it comes from a published series */
  year?: number;
  /** Unit of the factor (e.g., "tCO₂/MWh", "tCO₂e/MWh") */
  unit: string;
  /** Methodology description */
  methodology: string;
  /** Is this tCO₂e (equivalent) or just tCO₂? */
  isCo2e: boolean;
  /** Data collection date */
  collectionDate?: string;
  /** Version of the source data */
  version: string;
}

/** SIN average for 2023: 38.5 kg of CO₂ per MWh generated, as published by MCTI. */
export const MCTI_SIN_EMISSION_FACTOR = new Decimal("0.0385");

export const DEFAULT_SIN_EMISSION_FACTOR: EmissionFactorSource = {
  name: "MCTI, média anual do SIN no ano-base 2023",
  url: "https://agenciagov.ebc.com.br/noticias/202402/geracao-de-energia-eletrica-tem-a-menor-emissao-de-co2-dos-ultimos-onze-anos-1",
  year: 2023,
  unit: "tCO₂/MWh",
  methodology: "Média anual do Sistema Interligado Nacional, usada como aproximação",
  isCo2e: false,
  version: "publicado em 14/02/2024",
};

/** The factor is editable, so only the published value may carry the MCTI label. */
export function emissionFactorSource(factor: Decimal): EmissionFactorSource {
  if (factor.equals(MCTI_SIN_EMISSION_FACTOR)) return DEFAULT_SIN_EMISSION_FACTOR;
  return {
    name: "Fator informado nas premissas da instaladora, sem fonte registrada",
    unit: "tCO₂/MWh",
    methodology: "Valor definido pela instaladora",
    isCo2e: false,
    version: "premissas",
  };
}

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