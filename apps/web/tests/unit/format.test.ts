import { describe, expect, it } from "vitest";
import { brl, num } from "../../lib/format";

describe("formatação pt-BR", () => {
  it("usa vírgula decimal e ponto de milhar", () => {
    expect(num("4283.13")).toBe("4.283,13");
    expect(brl("10500")).toBe("R$\u00a010.500,00");
  });
});
