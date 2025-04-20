/**
 * Solar array sizing and generation estimation.
 */

import { Decimal } from "decimal.js";
import type {
  ConnectionType,
  MonthlyIrradiance,
  RoofGeometry,
  PerformanceRatio,
  SizingInput,
  SizingResult,
} from "./types";
import {
  AVAILABILITY_FLOOR,
  getDaysInMonth,
  DAYS_IN_MONTH,
  DAYS_IN_MONTH_LEAP,
  isLeapYear,
} from "./types";
import { wpToKwp, round } from "./units";

// Re-export constants from types
export { AVAILABILITY_FLOOR, DAYS_IN_MONTH, DAYS_IN_MONTH_LEAP, isLeapYear, getDaysInMonth };

/**
 * Calculates the orientation/tilt factor for a given roof geometry.
 * Uses daily integration of incidence angle over the daylight period
 * with the isotropic sky model approximation (Liu-Jordan).
 * This is a simplified model - in production, use a validated model like Perez or Hay-Davies.
 *
 * @param roof - Roof geometry (azimuth, tilt)
 * @param latitude - Site latitude in degrees
 * @returns Array of 12 monthly factors (ratio of POA irradiance to horizontal irradiance)
 */
export function calculateOrientationFactors(
  roof: RoofGeometry,
  latitude: number
): ReadonlyArray<number> {
  // As fórmulas de incidência medem o azimute a partir do sul; a entrada usa
  // 0° = norte, 90° = leste.
  const azimuthRad = ((roof.azimuth - 180) * Math.PI) / 180;
  const tiltRad = (roof.tilt * Math.PI) / 180;
  const latRad = (latitude * Math.PI) / 180;

  // Solar declination angle for each month (approximate, day 15 of each month)
  // Positive = Northern hemisphere summer, Negative = Southern hemisphere summer
  const declinationAngles = [
    -21.2, // Jan (SH summer)
    -13.4, // Feb
    -2.5,  // Mar
    9.4,   // Apr
    18.8,  // May
    23.1,  // Jun (NH summer / SH winter)
    21.2,  // Jul
    13.5,  // Aug
    2.2,   // Sep
    -9.6,  // Oct
    -18.9, // Nov
    -23.0, // Dec (SH summer)
  ].map((d) => (d * Math.PI) / 180);

  return declinationAngles.map((dec) => {
    // Sunset hour angle for horizontal surface
    // cos(ωs) = -tan(φ)tan(δ)
    const tanLat = Math.tan(latRad);
    const tanDec = Math.tan(dec);
    const cosOmegaS = -tanLat * tanDec;

    // Clamp to valid range
    const clampedCosOmegaS = Math.max(-1, Math.min(1, cosOmegaS));
    const omegaS = Math.acos(clampedCosOmegaS); // Sunset hour angle (rad)

    // For tilted surface, sunset hour angle is different
    // cos(ωs') = -tan(φ-β)tan(δ) for equator-facing surface
    // General case is more complex; use horizontal ωs as approximation for daily integration limits

    // Numerical integration over the day (40 steps)
    const steps = 40;
    let poaIntegral = 0;
    let horizontalIntegral = 0;

    for (let i = 0; i < steps; i++) {
      // Hour angle from -ωs to +ωs
      const omega = -omegaS + (2 * omegaS * (i + 0.5)) / steps;

      // Solar zenith angle
      // cos(θz) = sin(φ)sin(δ) + cos(φ)cos(δ)cos(ω)
      const cosZenith =
        Math.sin(latRad) * Math.sin(dec) +
        Math.cos(latRad) * Math.cos(dec) * Math.cos(omega);

      if (cosZenith <= 0) continue; // Night

      // Incidence angle on tilted surface
      // cos(θ) = sin(δ)sin(φ)cos(β) - sin(δ)cos(φ)sin(β)cos(γ)
      //         + cos(δ)cos(φ)cos(β)cos(ω) + cos(δ)sin(φ)sin(β)cos(γ)cos(ω)
      //         + cos(δ)sin(β)sin(γ)sin(ω)
      const cosIncidence =
        Math.sin(dec) * Math.sin(latRad) * Math.cos(tiltRad) -
        Math.sin(dec) * Math.cos(latRad) * Math.sin(tiltRad) * Math.cos(azimuthRad) +
        Math.cos(dec) * Math.cos(latRad) * Math.cos(tiltRad) * Math.cos(omega) +
        Math.cos(dec) * Math.sin(latRad) * Math.sin(tiltRad) * Math.cos(azimuthRad) * Math.cos(omega) +
        Math.cos(dec) * Math.sin(tiltRad) * Math.sin(azimuthRad) * Math.sin(omega);

      // Only count positive incidence (sun hitting the front of the panel)
      if (cosIncidence > 0) {
        poaIntegral += cosIncidence;
      }
      horizontalIntegral += cosZenith;
    }

    // Ratio of daily totals (beam component)
    // For isotropic diffuse, add (1+cosβ)/2 factor
    // For ground reflection, add ρ(1-cosβ)/2 factor (ρ≈0.2)
    // Simplified: just use beam ratio for now
    const beamRatio = horizontalIntegral > 0 ? poaIntegral / horizontalIntegral : 0;

    // Add isotropic diffuse component (approximate)
    // Diffuse on tilted / Diffuse on horizontal ≈ (1 + cosβ) / 2
    const diffuseRatio = (1 + Math.cos(tiltRad)) / 2;

    // Assume beam:diffuse ratio of about 70:30 for clear skies
    // This is a rough approximation
    const totalRatio = 0.7 * beamRatio + 0.3 * diffuseRatio;

    return Math.max(0, Math.min(1.5, totalRatio));
  });
}

/**
 * Calculates monthly specific yield (kWh/kWp) for each month.
 *
 * @param irradiance - Monthly horizontal irradiance (kWh/m²/day)
 * @param orientationFactors - Monthly POA/Horizontal factors
 * @param pr - Performance ratio
 * @param year - Year for leap year calculation
 * @returns Array of 12 monthly specific yields (kWh/kWp/month)
 */
export function calculateMonthlySpecificYield(
  irradiance: MonthlyIrradiance,
  orientationFactors: ReadonlyArray<number>,
  pr: PerformanceRatio,
  year: number
): ReadonlyArray<Decimal> {
  const results: Decimal[] = [];

  for (let month = 0; month < 12; month++) {
    const dailyIrradiance = irradiance.daily[month] ?? 0; // kWh/m²/day
    const days = getDaysInMonth(month, year);
    const factor = orientationFactors[month] ?? 0;

    // Monthly specific yield = daily irradiance × days × orientation factor × PR
    const yield_ = new Decimal(dailyIrradiance)
      .mul(days)
      .mul(factor)
      .mul(pr.value);

    results.push(round(yield_, 3));
  }

  return results;
}

/**
 * Calculates the target annual consumption for sizing.
 * Uses the maximum between zero and (consumption - availability floor).
 *
 * @param consumption - Monthly consumption (single value or 12 values)
 * @param connectionType - Connection type for availability floor
 * @returns Annual target consumption in kWh
 */
export function calculateAnnualTargetConsumption(
  consumption: number | ReadonlyArray<number>,
  connectionType: ConnectionType
): Decimal {
  const floor = AVAILABILITY_FLOOR[connectionType] ?? 0;

  if (Array.isArray(consumption)) {
    // 12 monthly values provided
    const monthlyTarget = consumption.map((c) => Math.max(0, c - floor));
    const annual = monthlyTarget.reduce((sum, c) => sum + c, 0);
    return new Decimal(annual);
  }
  // Single average monthly value (type narrowed to number)
  const monthlyTarget = Math.max(0, (consumption as number) - floor);
  return new Decimal(monthlyTarget * 12);
}

/**
 * Sizes the solar array based on consumption and irradiance.
 *
 * @param input - Sizing input parameters
 * @returns Sizing result with power, modules, area, and generation estimates
 */
export function sizeArray(input: SizingInput): SizingResult {
  const { irradiance, roof, module, pr, year, connectionType, consumption } = input;

  // 1. Calculate orientation factors
  const orientationFactors = calculateOrientationFactors(roof, irradiance.latitude);

  // 2. Calculate monthly specific yield (kWh/kWp/month)
  const monthlySpecificYield = calculateMonthlySpecificYield(
    irradiance,
    orientationFactors,
    pr,
    year
  );

  // 3. Annual specific yield (kWh/kWp/year)
  const annualSpecificYield = monthlySpecificYield.reduce(
    (sum, y) => sum.plus(y),
    new Decimal(0)
  );

  // 4. Annual target consumption (kWh/year)
  const annualTargetConsumption = calculateAnnualTargetConsumption(
    consumption,
    connectionType
  );

  // 5. Target power in kWp (before module rounding)
  // targetKwp = annualTargetConsumption / annualSpecificYield
  const targetKwp = annualSpecificYield.gt(0)
    ? round(annualTargetConsumption.dividedBy(annualSpecificYield), 3)
    : new Decimal(0);

  // 6. Module power in kWp
  const moduleKwp = wpToKwp(module.wp);

  // 7. Number of modules (ceiling)
  const wanted = targetKwp.gt(0)
    ? Math.ceil(targetKwp.dividedBy(moduleKwp).toNumber())
    : 0;
  const modules =
    input.limitToArea && roof.availableArea !== undefined
      ? Math.min(wanted, new Decimal(roof.availableArea).dividedToIntegerBy(module.area).toNumber())
      : wanted;

  // 8. Installed power (after rounding to whole modules)
  const installedKwp = round(moduleKwp.mul(modules), 3);

  // 9. Required area
  const requiredArea = round(new Decimal(module.area).mul(modules), 2);

  // 10. Check area constraint
  let fits = true;
  let availableArea: Decimal | undefined;
  let areaShortfall: Decimal | undefined;

  if (roof.availableArea !== undefined) {
    availableArea = new Decimal(roof.availableArea);
    fits = requiredArea.lte(availableArea);
    if (!fits) {
      areaShortfall = round(requiredArea.minus(availableArea), 2);
    }
  }

  // 11. Monthly generation (kWh) = installedKwp × monthlySpecificYield
  const monthlyGeneration = monthlySpecificYield.map((y) =>
    round(installedKwp.mul(y), 2)
  );

  // 12. Annual generation
  const annualGeneration = monthlyGeneration.reduce(
    (sum, g) => sum.plus(g),
    new Decimal(0)
  );

  return {
    targetKwp,
    installedKwp,
    modules,
    requiredArea,
    availableArea,
    fits,
    areaShortfall,
    annualSpecificYield: round(annualSpecificYield, 2),
    monthlyGeneration,
    annualGeneration: round(annualGeneration, 2),
    annualTargetConsumption: round(annualTargetConsumption, 2),
  };
}

/**
 * Estimates monthly generation for a given installed system.
 * Useful for re-calculating with different assumptions.
 *
 * @param installedKwp - Installed power in kWp
 * @param irradiance - Monthly horizontal irradiance
 * @param roof - Roof geometry
 * @param pr - Performance ratio
 * @param year - Year for leap year
 * @returns Monthly generation in kWh
 */
export function estimateMonthlyGeneration(
  installedKwp: Decimal,
  irradiance: MonthlyIrradiance,
  roof: RoofGeometry,
  pr: PerformanceRatio,
  year: number
): ReadonlyArray<Decimal> {
  const orientationFactors = calculateOrientationFactors(roof, irradiance.latitude);
  const monthlySpecificYield = calculateMonthlySpecificYield(
    irradiance,
    orientationFactors,
    pr,
    year
  );

  return monthlySpecificYield.map((y) => round(installedKwp.mul(y), 2));
}