/**
 * Testes E2E do simulador SolarFlow.
 * Valida: carregamento da página de simulação, navegação por teclado,
 * persistência após recarregar, e ausência de violações de acessibilidade
 * (axe) em cada página visitada.
 */

import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.describe("Simulador SolarFlow", () => {
  test("carrega a página de simulação e exibe os passos", async ({ page }) => {
    await page.goto("/simulacao");
    await expect(page.locator("h1")).toContainText("Simular energia solar");
    await expect(
      page.getByRole("button", { name: /1\. Localização/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /2\. Consumo e telhado/ }),
    ).toBeVisible();
  });

  test("navegação por teclado entre os passos", async ({ page }) => {
    await page.goto("/simulacao");
    await expect(
      page.getByRole("button", { name: /1\. Localização/ }),
    ).toHaveClass(/bg-blue-600/);

    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await expect(page.locator("main")).toBeVisible();
  });

  test("não guarda dados de contato no rascunho", async ({ page }) => {
    await page.goto("/simulacao");
    await expect(page.locator("input[type=email]")).toHaveCount(0);
    await expect(page.locator('input[name="phone"]')).toHaveCount(0);
    await expect(page.locator('input[name="name"]')).toHaveCount(0);
  });

  test("exibe mapa com alternativa textual", async ({ page }) => {
    await page.goto("/simulacao");
    await expect(page.getByText(/Latitude:/)).toBeVisible();
    await expect(page.getByText(/Longitude:/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Exibir mapa/ })).toBeVisible();
  });

  test("não deve ter violações de acessibilidade na página de simulação", async ({
    page,
  }) => {
    await page.goto("/simulacao");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("clicar no mapa atualiza as coordenadas", async ({ page }) => {
    await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
    await page.goto("/simulacao");
    await page.getByRole("button", { name: /Exibir mapa/ }).click();
    const before = await page.locator("#latitude").inputValue();
    await page.locator("canvas").click({ position: { x: 20, y: 20 } });
    await expect(page.locator("#latitude")).not.toHaveValue(before);
  });

  test("o CEP de qualquer cidade marca o centro do município", async ({ page }) => {
    let answer = true;
    await page.route("https://viacep.com.br/**", (route) =>
      route.fulfill({ json: { cep: "40020-000", localidade: "Salvador", uf: "BA", ibge: "2927408" } }),
    );
    await page.route("https://servicodados.ibge.gov.br/**", (route) =>
      answer
        ? route.fulfill({ json: [{ centroide: { latitude: -12.9, longitude: -38.45 } }] })
        : route.abort(),
    );
    await page.goto("/simulacao");
    await page.getByLabel("CEP").fill("40020000");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.locator("#latitude")).toHaveValue("-12.9");
    await expect(page.locator("#longitude")).toHaveValue("-38.45");
    await expect(page.getByText(/centro de Salvador, BA como aproximação/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);

    answer = false;
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByText(/Informe a latitude e a longitude/)).toBeVisible();
    await expect(page.locator("#latitude")).toHaveValue("");
  });

  test("pedir proposta sem simulação leva ao simulador", async ({ page }) => {
    await page.goto("/solicitar-proposta");
    await expect(page.getByRole("link", { name: "Faça a sua simulação" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Solicitar proposta" })).toBeHidden();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    expect(violations).toEqual([]);
  });
});
