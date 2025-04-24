import { describe, expect, it } from "vitest";
import { getFioBTransitionPercentage } from "./energy";

describe("cenário do Fio B a partir de 2029", () => {
  it("não altera os anos da transição legal", () => {
    expect(getFioBTransitionPercentage(2028, 0.5)).toBe(0.9);
  });

  it("usa o cenário informado depois da transição", () => {
    expect(getFioBTransitionPercentage(2029, 0.9)).toBe(0.9);
    expect(getFioBTransitionPercentage(2040)).toBe(1);
  });
});
