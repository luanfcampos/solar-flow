/**
 * Página do resultado: conteúdo entregue pelo servidor, falha de carregamento
 * e recálculo no navegador.
 */

import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const API = "http://localhost:3333/v1/simulations";
const input = {
  latitude: -20.7587,
  longitude: -42.8666,
  connectionType: "monofasico",
  monthlyConsumption: 350,
  roof: { azimuth: 0, tilt: 20 },
};
const tags = ["wcag2a", "wcag2aa", "wcag22aa"];

test("o HTML do servidor já traz os números, o gráfico e as tabelas", async ({ request }) => {
  const { publicId } = await (await request.post(API, { data: input })).json();
  const html = await (await request.get(`/resultado/${publicId}`)).text();
  expect(html).toContain("Resumo do dimensionamento");
  expect(html).toContain("Gráfico de barras mensal de geração e consumo em kWh");
  expect(html).toContain("Fluxo de caixa anual");
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
});

test("a tabela mensal traz os mesmos números do gráfico", async ({ page, request }) => {
  const consumption = [600, 550, 400, 120, 80, 20, 15, 30, 90, 200, 450, 620];
  const data = { ...input, monthlyConsumption: undefined, monthlyConsumptionValues: consumption };
  const { publicId } = await (await request.post(API, { data })).json();
  await page.goto(`/resultado/${publicId}`);
  // The streamed result stays hidden until React reveals it; keys sent before that are lost.
  const summary = page.getByText("Tabela mensal");
  await expect(summary).toBeVisible();
  await summary.press("Enter");

  const table = page.getByRole("table", { name: "Geração e consumo por mês, em kWh" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toBeVisible();
  const bars = await page.getByRole("img", { name: /Gráfico de barras mensal/ })
    .locator("rect > title").allTextContents();
  for (let i = 0; i < 12; i++) {
    const [month, generation, consumed] = await rows.nth(i).locator("th, td").allTextContents();
    expect(consumed).toBe(String(consumption[i]));
    expect(bars.slice(2 * i, 2 * i + 2)).toEqual([
      `Geração em ${month}: ${generation} kWh`,
      `Consumo em ${month}: ${consumed} kWh`,
    ]);
  }
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
});

test("simulação inexistente mostra o erro", async ({ page }) => {
  await page.goto("/resultado/pub_inexistente");
  await expect(page.locator("main").getByRole("alert")).toContainText("not found");
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
});

test("recalcula só com o que cabe no telhado", async ({ page, request }) => {
  const data = { ...input, roof: { ...input.roof, availableArea: 5 } };
  const { publicId } = await (await request.post(API, { data })).json();
  await page.goto(`/resultado/${publicId}`);
  const button = page.getByRole("button", { name: "Simular só o que cabe no telhado" });

  await button.click();
  await expect(page.getByText("Só é possível recalcular no navegador")).toBeVisible();

  await page.evaluate(
    ([id, body]) => localStorage.setItem(`solarflow:request:${id}`, body!),
    [publicId as string, JSON.stringify(data)],
  );
  await button.click();
  await expect(page.getByText("Cenário limitado pela área")).toBeVisible();
  expect(page.url()).not.toContain(publicId);
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
});
