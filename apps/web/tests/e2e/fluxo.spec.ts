/**
 * Fluxo completo de uma residência em Viçosa, MG: simulação, novas premissas,
 * comparação, proposta, PDF do cliente e PDF no painel. Usa o ViaCEP simulado,
 * dados fictícios e a caixa de saída local do modo demo.
 */

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Download, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

const password = process.env["SEED_VENDOR_PASSWORD"];
const outbox = resolve(
  process.env["STORAGE_PRIVATE_DIR"] ?? resolve(process.cwd(), "../../private"),
  "outbox/outbox.log",
);

async function expectAccessible(page: Page): Promise<void> {
  // Mede a página parada: o título pode chegar depois do conteúdo e um botão
  // recém-habilitado ainda está mudando de opacidade.
  await expect(page).toHaveTitle(/SolarFlow/);
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
}

async function expectPdf(download: Download): Promise<void> {
  const content = readFileSync(await download.path());
  expect(content.subarray(0, 5).toString("ascii")).toBe("%PDF-");
}

function linkFor(email: string): string | undefined {
  if (!existsSync(outbox)) return undefined;
  const message = readFileSync(outbox, "utf8")
    .split("--- Demo email")
    .find((part) => part.includes(`To: ${email}\n`));
  return message ? /Proposal-Link: (\S+)/.exec(message)?.[1] : undefined;
}

test("Viçosa: da simulação ao PDF do cliente e da instaladora", async ({ page }, info) => {
  test.skip(!password, "exige API, worker e SEED_VENDOR_PASSWORD");
  test.setTimeout(90_000);
  const email = `fluxo-${info.project.name}-${Date.now()}@example.com`;

  await page.route("https://viacep.com.br/**", (route) =>
    route.fulfill({ json: { cep: "36570-000", localidade: "Viçosa", uf: "MG", ibge: "3171303" } }),
  );
  await page.route("https://servicodados.ibge.gov.br/**", (route) =>
    route.fulfill({ json: [{ centroide: { latitude: -20.7404, longitude: -42.8855 } }] }),
  );

  await page.goto("/");
  await expectAccessible(page);
  await page.getByRole("link", { name: "Simular energia solar" }).click();

  await page.getByLabel("CEP").fill("36570000");
  await page.getByRole("button", { name: "Buscar" }).click();
  const distributor = page.getByLabel("Distribuidora de energia");
  const cemig = distributor.locator("option", { hasText: "CEMIG" }).first();
  await expect(cemig).toBeAttached();
  await distributor.selectOption((await cemig.getAttribute("value"))!);
  await page.getByRole("button", { name: "Avançar para consumo e telhado" }).click();
  await page.getByLabel("Consumo médio mensal (kWh)").fill("350");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Concluir simulação" }).click();

  await expect(page.getByRole("heading", { name: "Resultado da simulação" })).toBeVisible();
  await expect(page.getByText("Potência instalada").first()).toBeVisible();
  await expectAccessible(page);
  const first = page.url();

  await page.getByRole("button", { name: "Abrir editor de premissas" }).click();
  await page.getByLabel("Custo por Wp (R$/Wp)").fill("4.2");
  await page.getByRole("button", { name: "Recalcular com novas premissas" }).click();
  await expect(page).not.toHaveURL(first);
  await expect(page.getByText("Potência instalada").first()).toBeVisible();
  const second = page.url();

  await page.goto("/comparar");
  // A marcação acompanha o endereço da página, por isso uma de cada vez.
  for (const box of await page.getByRole("checkbox").all()) {
    await box.click();
    await expect(box).toBeChecked();
  }
  await expect(page.getByRole("table")).toHaveCount(2);
  await expectAccessible(page);

  await page.goto(second);
  await page.getByRole("link", { name: "Solicitar proposta desta simulação" }).click();
  await page.getByLabel("Nome completo").fill("Pessoa Fictícia");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Telefone").fill("31900000000");
  await page.getByRole("checkbox").check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Solicitar proposta" }).click();
  if (process.env["PROPOSAL_LINK_ON_SCREEN"] === "1") {
    await expect(page).toHaveURL(/\/proposta\/.+token=/);
  } else {
    await expect(page.getByText(/Pedido de proposta registrado/)).toBeVisible();
    await expect.poll(() => Boolean(linkFor(email)), { timeout: 30_000 }).toBe(true);
    const link = new URL(linkFor(email)!);
    await page.goto(`${link.pathname}${link.search}`);
  }
  const button = page.getByRole("button", { name: "Baixar proposta (PDF)" });
  await expect(button).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  const [customerPdf] = await Promise.all([page.waitForEvent("download"), button.click()]);
  await expectPdf(customerPdf);

  await page.goto("/painel");
  await page.getByLabel("E-mail").fill("vendedor@solarflow.demo");
  await page.getByLabel("Senha").fill(password!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByLabel(/Buscar por nome/).fill(email);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  const [staffPdf] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar PDF" }).click(),
  ]);
  await expectPdf(staffPdf);

  await page.goto("/privacidade");
  await expectAccessible(page);
});
