/**
 * Testes E2E da página de comparação pública de cenários.
 * Valida: carregamento por URL com UUIDs, comparador de até três cenários,
 * navegação por teclado e ausência de violações de acessibilidade (axe).
 */

import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.describe("Comparação pública de cenários", () => {
  test("sem cenários, orienta a escolha", async ({ page }) => {
    await page.goto("/comparar");
    await expect(page.locator("h1")).toContainText("Comparar simulações");
    await expect(page.getByText("Escolha ao menos um cenário.")).toBeVisible();
  });

  test("exibe título e descrição da comparação", async ({ page }) => {
    await page.goto("/comparar");
    await expect(page.getByText(/não\s+contêm dados de contato/)).toBeVisible();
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

  test("adiciona um cenário pelo link, sem editar o endereço", async ({ page, request }) => {
    const api = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:3333";
    test.skip(!process.env["SEED_VENDOR_PASSWORD"], "exige a API em execução");
    const created = await request.post(`${api}/v1/simulations`, {
      data: {
        latitude: -20.75,
        longitude: -42.88,
        connectionType: "monofasico",
        monthlyConsumption: 300,
        roof: { azimuth: 0, tilt: 20 },
      },
    });
    const { publicId } = (await created.json()) as { publicId: string };

    await page.goto("/comparar");
    await page.getByLabel("Adicionar pelo link").fill(`http://exemplo/resultado/${publicId}`);
    await page.getByRole("button", { name: "Adicionar" }).click();
    await expect(page).toHaveURL(new RegExp(publicId));
    await expect(page.getByRole("table")).toBeVisible();
  });
});
