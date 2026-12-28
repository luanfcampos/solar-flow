// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ProposalPage from "../../app/proposta/[id]/page";
import { getProposalStatus } from "../../lib/api";

vi.mock("../../lib/api", () => ({ getProposalStatus: vi.fn(), getProposalDownloadUrl: vi.fn() }));

const proposal = { id: "p1", downloadToken: "t", createdAt: "2025-01-01", expiresAt: "2999-01-01" };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("waits for the PDF, survives a network failure and stops when it is ready", async () => {
  vi.mocked(getProposalStatus)
    .mockResolvedValueOnce({ ...proposal, status: "pending" })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ ...proposal, status: "sent" });
  render(<ProposalPage params={{ id: "p1" }} searchParams={{ token: "t" }} />);

  await act(() => vi.advanceTimersByTimeAsync(2500));
  expect(screen.getByRole("status").textContent).toMatch(/Gerando sua proposta/);
  for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByRole("button", { name: "Baixar proposta (PDF)" })).toBeTruthy();
  expect(getProposalStatus).toHaveBeenCalledTimes(3);
});
