/**
 * Unit tests for unit conversion utilities.
 * Validates conversions against known values.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  wpToKwp,
  kwpToWp,
  whToKwh,
  kwhToWh,
  rPerMwhToRPerKwh,
  rPerKwhToRPerMwh,
  round,
} from "./units";

describe("Unit conversions", () => {
  describe("wpToKwp", () => {
    it("converts 1000 Wp to 1 kWp", () => {
      expect(wpToKwp(1000).equals(1)).toBe(true);
    });

    it("converts 500 Wp to 0.5 kWp", () => {
      expect(wpToKwp(500).equals(0.5)).toBe(true);
    });

    it("converts 3010 Wp to 3.01 kWp", () => {
      expect(wpToKwp(3010).equals(3.01)).toBe(true);
    });

    it("converts 0 Wp to 0 kWp", () => {
      expect(wpToKwp(0).equals(0)).toBe(true);
    });

    it("accepts Decimal input", () => {
      expect(wpToKwp(new Decimal(2500)).equals(2.5)).toBe(true);
    });

    it("returns Decimal instance", () => {
      expect(wpToKwp(1000) instanceof Decimal).toBe(true);
    });
  });

  describe("kwpToWp", () => {
    it("converts 1 kWp to 1000 Wp", () => {
      expect(kwpToWp(1).equals(1000)).toBe(true);
    });

    it("converts 3.5 kWp to 3500 Wp", () => {
      expect(kwpToWp(3.5).equals(3500)).toBe(true);
    });

    it("converts 0.5 kWp to 500 Wp", () => {
      expect(kwpToWp(0.5).equals(500)).toBe(true);
    });

    it("accepts Decimal input", () => {
      expect(kwpToWp(new Decimal("2.5")).equals(2500)).toBe(true);
    });
  });

  describe("whToKwh", () => {
    it("converts 1000 Wh to 1 kWh", () => {
      expect(whToKwh(1000).equals(1)).toBe(true);
    });

    it("converts 360000 Wh to 360 kWh", () => {
      expect(whToKwh(360000).equals(360)).toBe(true);
    });

    it("accepts Decimal input", () => {
      expect(whToKwh(new Decimal(500)).equals(0.5)).toBe(true);
    });
  });

  describe("kwhToWh", () => {
    it("converts 1 kWh to 1000 Wh", () => {
      expect(kwhToWh(1).equals(1000)).toBe(true);
    });

    it("converts 360 kWh to 360000 Wh", () => {
      expect(kwhToWh(360).equals(360000)).toBe(true);
    });
  });

  describe("rPerMwhToRPerKwh", () => {
    it("converts 200 R$/MWh to 0.20 R$/kWh", () => {
      expect(rPerMwhToRPerKwh(200).equals(0.2)).toBe(true);
    });

    it("converts 1000 R$/MWh to 1 R$/kWh", () => {
      expect(rPerMwhToRPerKwh(1000).equals(1)).toBe(true);
    });
  });

  describe("rPerKwhToRPerMwh", () => {
    it("converts 0.20 R$/kWh to 200 R$/MWh", () => {
      expect(rPerKwhToRPerMwh(0.2).equals(200)).toBe(true);
    });

    it("converts 1 R$/kWh to 1000 R$/MWh", () => {
      expect(rPerKwhToRPerMwh(1).equals(1000)).toBe(true);
    });
  });

  describe("round", () => {
    it("rounds to 3 decimal places by default", () => {
      expect(round(new Decimal("1.23456")).equals(1.235)).toBe(true);
    });

    it("rounds to specified decimal places", () => {
      expect(round(new Decimal("1.23456"), 2).equals(1.23)).toBe(true);
      expect(round(new Decimal("1.23456"), 4).equals(1.2346)).toBe(true);
    });

    it("handles whole numbers", () => {
      expect(round(new Decimal(5)).equals(5)).toBe(true);
    });

    it("handles zero", () => {
      expect(round(new Decimal(0)).equals(0)).toBe(true);
    });
  });

  describe("Round-trip conversions", () => {
    it("wpToKwp -> kwpToWp preserves value", () => {
      const original = new Decimal("3010");
      const kwp = wpToKwp(original);
      const back = kwpToWp(kwp);
      expect(back.equals(original)).toBe(true);
    });

    it("whToKwh -> kwhToWh preserves value", () => {
      const original = new Decimal("360000");
      const kwh = whToKwh(original);
      const back = kwhToWh(kwh);
      expect(back.equals(original)).toBe(true);
    });

    it("rPerMwhToRPerKwh -> rPerKwhToRPerMwh preserves value", () => {
      const original = new Decimal("200");
      const rPerKwh = rPerMwhToRPerKwh(original);
      const back = rPerKwhToRPerMwh(rPerKwh);
      expect(back.equals(original)).toBe(true);
    });
  });
});