import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCityCenter } from "../../lib/ibge";

const respond = (body: unknown, ok = true) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, json: async () => body }));

afterEach(() => vi.unstubAllGlobals());

describe("fetchCityCenter", () => {
  it("returns the center of the city", async () => {
    respond([{ id: "3550308", centroide: { longitude: -46.6481, latitude: -23.6501 } }]);
    expect(await fetchCityCenter("3550308")).toEqual({ latitude: -23.6501, longitude: -46.6481 });
  });

  it("returns null for an unusable answer, so the person can type the point", async () => {
    for (const body of [[], [{}], [{ centroide: { latitude: "x" } }]]) {
      respond(body);
      expect(await fetchCityCenter("3550308")).toBeNull();
    }
    respond([], false);
    expect(await fetchCityCenter("3550308")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await fetchCityCenter("3550308")).toBeNull();
  });

  it("does not call the service without a valid city code", async () => {
    respond([]);
    expect(await fetchCityCenter("")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
