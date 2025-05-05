/** Painel da instaladora, com um lead fictício criado pela API. */

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const API = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:3333";
const password = process.env["SEED_VENDOR_PASSWORD"];

test.describe("painel da instaladora", () => {
  test.skip(!password, "exige a API em execução e SEED_VENDOR_PASSWORD");

  test("vendedor entra, busca o lead, muda o status e sai", async ({ page, request }, info) => {
    const email = `painel-${info.project.name}-${Date.now()}@example.com`;
    const simulation = await request.post(`${API}/v1/simulations`, {
      data: {
        latitude: -20.7587,
        longitude: -42.8666,
        connectionType: "monofasico",
        monthlyConsumption: 300,
        roof: { azimuth: 0, tilt: 20 },
      },
    });
    const { publicId: simulationId } = (await simulation.json()) as { publicId: string };
    const created = await request.post(`${API}/v1/leads`, {
      data: { name: "Pessoa Fictícia", email, phone: "31900000000", consent: true, consentVersion: "v1", simulationId },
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

  test("vendedor não acessa premissas nem falhas", async ({ page, request }) => {
    const login = await request.post(`${API}/v1/auth/login`, {
      data: { email: "vendedor@solarflow.demo", password },
    });
    const { accessToken } = (await login.json()) as { accessToken: string };
    const headers = { Authorization: `Bearer ${accessToken}` };
    expect((await request.get(`${API}/v1/admin/assumptions`, { headers })).status()).toBe(403);
    expect((await request.put(`${API}/v1/admin/assumptions`, { headers, data: {} })).status()).toBe(403);
    expect((await request.get(`${API}/v1/admin/jobs/failed`, { headers })).status()).toBe(403);

    await page.goto("/painel");
    await page.getByLabel("E-mail").fill("vendedor@solarflow.demo");
    await page.getByLabel("Senha").fill(password!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Perfil: Vendedor")).toBeVisible();
    await expect(page.getByRole("button", { name: "Premissas" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Falhas" })).toHaveCount(0);
  });

  test("administrador publica uma versão e consulta as falhas", async ({ page }) => {
    const adminPassword = process.env["SEED_ADMIN_PASSWORD"];
    test.skip(!adminPassword, "exige SEED_ADMIN_PASSWORD");

    await page.goto("/painel");
    await page.getByLabel("E-mail").fill("admin@solarflow.demo");
    await page.getByLabel("Senha").fill(adminPassword!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByRole("button", { name: "Premissas" }).click();
    await page.getByRole("button", { name: "Publicar nova versão" }).click();
    await expect(page.getByText(/Versão v.* publicada\./)).toBeVisible();
    await page.getByRole("button", { name: "Falhas" }).click();
    await expect(page.getByRole("region", { name: "Falhas de entrega" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  });
});
