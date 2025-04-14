// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TurnstileWidget } from "../../components/turnstile-widget";

afterEach(() => {
  cleanup();
  delete window.turnstile;
});

describe("TurnstileWidget", () => {
  it("renders once, delivers the token and resets on demand", () => {
    const onToken = vi.fn();
    const reset = vi.fn();
    const renderWidget = vi.fn((_el: HTMLElement, options: { callback: (t: string) => void }) => {
      options.callback("token-ficticio");
      return "widget-1";
    });
    window.turnstile = { render: renderWidget, reset, remove: vi.fn() };

    const view = render(<TurnstileWidget siteKey="chave" onToken={onToken} resetSignal={0} />);
    expect(onToken).toHaveBeenCalledWith("token-ficticio");

    view.rerender(<TurnstileWidget siteKey="chave" onToken={onToken} resetSignal={1} />);
    expect(renderWidget).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledWith("widget-1");
  });
});
