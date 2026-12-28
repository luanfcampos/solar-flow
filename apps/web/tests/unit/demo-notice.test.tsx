// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoNotice } from "../../components/demo-notice";

const starting = /servidor está iniciando/;

describe("DemoNotice", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks for fictitious data and stays quiet when the API is awake", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    render(<DemoNotice />);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText(/Não informe dados reais/)).toBeTruthy();
    expect(screen.queryByText(starting)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("warns while the API starts, retries and clears the warning", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true }),
    );
    render(<DemoNotice />);
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.getByText(starting)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(7000));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(screen.queryByText(starting)).toBeNull();
  });
});
