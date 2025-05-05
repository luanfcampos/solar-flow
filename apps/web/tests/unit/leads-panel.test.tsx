// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LeadsPanel } from "../../components/panel/leads-panel";
import { staffJson } from "../../lib/staff";

vi.mock("../../lib/staff", () => ({ staffJson: vi.fn(), openProposal: vi.fn() }));
afterEach(cleanup);

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LeadsPanel />
    </QueryClientProvider>,
  );
}

describe("LeadsPanel", () => {
  it("mostra a lista vazia", async () => {
    vi.mocked(staffJson).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    renderPanel();
    expect(await screen.findByText("Nenhum lead encontrado.")).toBeTruthy();
  });

  it("mostra o erro e permite tentar de novo", async () => {
    vi.mocked(staffJson).mockRejectedValue(new Error("API indisponível"));
    renderPanel();
    expect((await screen.findByRole("alert")).textContent).toContain("API indisponível");
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeTruthy();
  });

  it("avisa quando a proposta ou o e-mail falharam", async () => {
    const lead = {
      id: "lead-1",
      name: "Pessoa Fictícia",
      email: "pessoa@example.com",
      phone: "31900000000",
      status: "new",
      createdAt: "2025-03-01T12:00:00Z",
      proposals: [
        { id: "p1", status: "failed", emailStatus: "pending" },
        { id: "p2", status: "sent", emailStatus: "failed" },
      ],
    };
    vi.mocked(staffJson).mockResolvedValue({ items: [lead], total: 1, page: 1, pageSize: 20 });
    renderPanel();
    expect(await screen.findByText("Falha ao gerar a proposta.")).toBeTruthy();
    expect(screen.getByText("O e-mail com a proposta não foi enviado.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Baixar PDF" })).toHaveLength(1);
  });
});
