/** Painel da instaladora, com um lead fictício criado pela API. */

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const API = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:3333";
const password = process.env["SEED_VENDOR_PASSWORD"];

test.describe("painel da instaladora", () => {
  test.skip(!password, "exige a API em execução e SEED_VENDOR_PASSWORD");

  test("vendedor entra, busca o lead, muda o status e sai", async ({ page, request }, info) => {
    const email = `painel-${info.project.name}-${Date.now()}@example.com`;
    const created = await request.post(`${API}/v1/leads`, {
      data: { name: "Pessoa Fictícia", email, phone: "31900000000", consent: true, consentVersion: "v1" },
    });
    expect(created.ok()).toBeTruthy();

    await page.goto("/painel");
    await page.getByLabel("E-mail").fill("vendedor@solarflow.demo");
    await page.getByLabel("Senha").fill(password!);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByText("Perfil: Vendedor")).toBeVisible();
    await page.getByLabel(/Buscar por nome/).fill(email);
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByText(email)).toBeVisible();

    await page.getByLabel("Status de Pessoa Fictícia").selectOption("contacted");
    await expect(page.getByText("Status atualizado.")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze()).violations).toEqual([]);

    await page.reload();
    await expect(page.getByText("Perfil: Vendedor")).toBeVisible();
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });
});
