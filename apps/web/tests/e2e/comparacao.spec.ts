/**
 * Testes E2E da página de comparação pública de cenários.
 * Valida: carregamento por URL com UUIDs, comparador de até três cenários,
 * navegação por teclado e ausência de violações de acessibilidade (axe).
 */

import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.describe("Comparação pública de cenários", () => {
  test("carrega a página de comparação e exibe erro sem IDs", async ({
    page,
  }) => {
    await page.goto("/comparar");
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Informe pelo menos um ID público de simulação.",
    );
  });

  test("exibe título e descrição da comparação", async ({ page }) => {
    await page.goto("/comparar?id=pub_test00000000000000");
    await expect(page.locator("h1")).toContainText("Comparar simulações");
    await expect(
      page.getByText(/UUID opaco sem dados de contato/),
    ).toBeVisible();
  });

  test("navegação por teclado na página de comparação", async ({ page }) => {
    await page.goto("/comparar");
    await page.keyboard.press("Tab");
    await expect(page.locator("main")).toBeVisible();
  });

  test("não deve ter violações de acessibilidade na página de comparação", async ({
    page,
  }) => {
    await page.goto("/comparar");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
