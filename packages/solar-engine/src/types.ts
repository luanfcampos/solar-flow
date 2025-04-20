/**
 * Core types for the solar calculation engine.
 * All values use Decimal for monetary/precision calculations where needed.
 */

import type { Decimal } from "decimal.js";

/** Connection type for group B consumers (REN 1000 Art. 291) */
export type ConnectionType =
  | "monofasico"      // Monofásico ou bifásico a dois condutores: 30 kWh
  | "bifasico"        // Bifásico a três condutores: 50 kWh
  | "trifasico";      // Trifásico: 100 kWh

/** Monthly irradiance data (kWh/m²/day) for a specific location */
export interface MonthlyIrradiance {
  /** Irradiance values for each month (Jan = index 0) */
  daily: ReadonlyArray<number>; // length 12
  /** Source identifier (e.g., "INPE/LABREN Atlas 2017") */
  source: string;
  /** Version of the source data */
  version: string;
  /** Latitude of the measurement point */
  latitude: number;
  /** Longitude of the measurement point */
  longitude: number;
  /** Distance from requested location to this point (km) */
  distanceKm: number;
}

/** Roof geometry parameters */
export interface RoofGeometry {
  /** Azimuth orientation in degrees (0 = North, 90 = East, 180 = South, 270 = West) */
  azimuth: number;
  /** Tilt angle in degrees from horizontal (0 = flat, 90 = vertical) */
  tilt: number;
  /** Available area in square meters (optional) */
  availableArea?: number;
}

/** Module specifications */
export interface ModuleSpec {
  /** Peak power in watts-peak (Wp) */
  wp: number;
  /** Module area in square meters */
  area: number;
  /** Module efficiency (optional, for reference) */
  efficiency?: number;
}

/** Performance Ratio (PR) - system losses factor */
export interface PerformanceRatio {
  /** PR value (typically 0.75-0.85) */
  value: number;
  /** Description of what losses are included */
  description: string;
}

/** Availability floor by connection type (REN 1000 Art. 291) in kWh/month */
export const AVAILABILITY_FLOOR: Record<ConnectionType, number> = {
  monofasico: 30,
  bifasico: 50,
  trifasico: 100,
};

/** Days in each month (non-leap year) */
export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Days in each month (leap year) */
export const DAYS_IN_MONTH_LEAP = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Checks if a year is leap */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Returns days in month for a given year */
export function getDaysInMonth(month: number, year: number): number {
  const days = isLeapYear(year) ? DAYS_IN_MONTH_LEAP : DAYS_IN_MONTH;
  return days[month] ?? 30;
}

/** Input parameters for sizing a solar array */
export interface SizingInput {
  /** Reduz a quantidade de módulos ao que cabe na área informada. */
  limitToArea?: boolean;
  /** Average monthly consumption in kWh (or 12 monthly values) */
  consumption: number | ReadonlyArray<number>;
  /** Connection type */
  connectionType: ConnectionType;
  /** Monthly irradiance at the location */
  irradiance: MonthlyIrradiance;
  /** Roof geometry */
  roof: RoofGeometry;
  /** Module specification */
  module: ModuleSpec;
  /** Performance ratio */
  pr: PerformanceRatio;
  /** Target year for calculation (for leap year handling) */
  year: number;
}

/** Result of array sizing */
export interface SizingResult {
  /** Target power in kWp (before rounding to whole modules) */
  targetKwp: Decimal;
  /** Installed power in kWp (after rounding to whole modules) */
  installedKwp: Decimal;
  /** Number of modules */
  modules: number;
  /** Required area in m² */
  requiredArea: Decimal;
  /** Available area in m² (if provided) */
  availableArea?: Decimal;
  /** Whether the system fits in the available area */
  fits: boolean;
  /** Area shortfall in m² (if not fits) */
  areaShortfall?: Decimal;
  /** Annual specific yield (kWh/kWp/year) */
  annualSpecificYield: Decimal;
  /** Monthly generation estimates (kWh) */
  monthlyGeneration: ReadonlyArray<Decimal>;
  /** Annual generation (kWh) */
  annualGeneration: Decimal;
  /** Consumption used for sizing (kWh/year) */
  annualTargetConsumption: Decimal;
}