import { describe, expect, it } from "vitest";
import { sizeArray, type SizingInput } from "./sizing";

// 500 kWh/mês pedem mais módulos do que os dois que cabem em 5 m².
const input: SizingInput = {
  consumption: Array(12).fill(500),
  connectionType: "monofasico",
  irradiance: {
    daily: Array(12).fill(5),
    source: "fictícia",
    version: "teste",
    latitude: -20.75,
    longitude: -42.88,
    distanceKm: 0,
  },
  roof: { azimuth: 0, tilt: 20, availableArea: 5 },
  module: { wp: 500, area: 2.2 },
  pr: { value: 0.8, description: "teste" },
  year: 2025,
};

describe("cenário limitado pela área", () => {
  it("mantém o aviso quando não há limite", () => {
    expect(sizeArray(input).fits).toBe(false);
  });

  it("usa só os módulos que cabem", () => {
    const result = sizeArray({ ...input, limitToArea: true });
    expect(result.modules).toBe(2);
    expect(result.installedKwp.toNumber()).toBe(1);
    expect(result.fits).toBe(true);
    expect(result.targetKwp.gt(result.installedKwp)).toBe(true);
  });
});
