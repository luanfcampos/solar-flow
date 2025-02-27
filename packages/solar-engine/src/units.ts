/**
 * Unit conversion utilities for the solar engine.
 * All conversions are explicit and use Decimal for precision.
 */

import { Decimal } from "decimal.js";

/**
 * Converts watts-peak (Wp) to kilowatts-peak (kWp).
 * 1 kWp = 1000 Wp
 *
 * @param wp - Power in watts-peak
 * @returns Power in kilowatts-peak
 */
export function wpToKwp(wp: number | Decimal): Decimal {
  const value = new Decimal(wp);
  return value.dividedBy(1000);
}

/**
 * Converts kilowatts-peak (kWp) to watts-peak (Wp).
 * 1 kWp = 1000 Wp
 *
 * @param kwp - Power in kilowatts-peak
 * @returns Power in watts-peak
 */
export function kwpToWp(kwp: number | Decimal): Decimal {
  const value = new Decimal(kwp);
  return value.mul(1000);
}

/**
 * Converts watt-hours (Wh) to kilowatt-hours (kWh).
 * 1 kWh = 1000 Wh
 *
 * @param wh - Energy in watt-hours
 * @returns Energy in kilowatt-hours
 */
export function whToKwh(wh: number | Decimal): Decimal {
  const value = new Decimal(wh);
  return value.dividedBy(1000);
}

/**
 * Converts kilowatt-hours (kWh) to watt-hours (Wh).
 * 1 kWh = 1000 Wh
 *
 * @param kwh - Energy in kilowatt-hours
 * @returns Energy in watt-hours
 */
export function kwhToWh(kwh: number | Decimal): Decimal {
  const value = new Decimal(kwh);
  return value.mul(1000);
}

/**
 * Converts R$/MWh to R$/kWh.
 * 1 R$/MWh = 0.001 R$/kWh
 *
 * @param rPerMwh - Price in R$/MWh
 * @returns Price in R$/kWh
 */
export function rPerMwhToRPerKwh(rPerMwh: number | Decimal): Decimal {
  const value = new Decimal(rPerMwh);
  return value.dividedBy(1000);
}

/**
 * Converts R$/kWh to R$/MWh.
 * 1 R$/kWh = 1000 R$/MWh
 *
 * @param rPerKwh - Price in R$/kWh
 * @returns Price in R$/MWh
 */
export function rPerKwhToRPerMwh(rPerKwh: number | Decimal): Decimal {
  const value = new Decimal(rPerKwh);
  return value.mul(1000);
}

/**
 * Rounds a Decimal to a specified number of decimal places.
 * Uses Decimal's toFixed for consistent rounding behavior.
 *
 * @param value - The value to round
 * @param decimalPlaces - Number of decimal places (default: 3)
 * @returns Rounded Decimal
 */
export function round(value: Decimal, decimalPlaces = 3): Decimal {
  return new Decimal(value.toFixed(decimalPlaces));
}