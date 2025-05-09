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
