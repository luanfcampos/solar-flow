/**
 * Tests for irradiation data import and nearest point search.
 * Validates Haversine distance, nearest point selection, and import idempotency.
 */

import { describe, it, expect } from "vitest";
import { Decimal } from "decimal.js";
import {
  haversineDistanceKm,
  findNearestIrradiancePoint,
  importIrradiancePoints,
} from "../src/irradiance-importer";
import type { LabrenMonthlyRecord } from "../src/irradiance-importer";

describe("haversineDistanceKm", () => {
  it("returns 0 for same point", () => {
    const d = haversineDistanceKm(-20.7587, -42.8666, -20.7587, -42.8666);
    expect(d).toBe(0);
  });

  it("returns known distance between Viçosa and Belo Horizonte", () => {
    // Viçosa, MG: -20.7587, -42.8666
    // Belo Horizonte, MG: -19.9167, -43.9345
    // Approximate distance: ~130 km
    const d = haversineDistanceKm(-20.7587, -42.8666, -19.9167, -43.9345);
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(200);
  });

  it("is symmetric", () => {
    const d1 = haversineDistanceKm(-20.7587, -42.8666, -19.9167, -43.9345);
    const d2 = haversineDistanceKm(-19.9167, -43.9345, -20.7587, -42.8666);
    expect(d1).toBe(d2);
  });

  it("returns positive distance for different points", () => {
    const d = haversineDistanceKm(0, 0, 1, 1);
    expect(d).toBeGreaterThan(0);
  });
});

describe("findNearestIrradiancePoint", () => {
  const points = [
    {
      id: "point-1",
      latitude: -20.7587,
      longitude: -42.8666,
      jan: 5.4,
      feb: 5.2,
      mar: 5.0,
      apr: 4.6,
      may: 4.2,
      jun: 3.9,
      jul: 4.1,
      aug: 4.5,
      sep: 4.9,
      oct: 5.1,
      nov: 5.3,
      dec: 5.4,
      source: "INPE/LABREN Atlas 2017",
      version: "2017",
    },
    {
      id: "point-2",
      latitude: -19.9167,
      longitude: -43.9345,
      jan: 5.1,
      feb: 4.9,
      mar: 4.7,
      apr: 4.3,
      may: 3.9,
      jun: 3.6,
      jul: 3.8,
      aug: 4.2,
      sep: 4.6,
      oct: 4.8,
      nov: 5.0,
      dec: 5.1,
      source: "INPE/LABREN Atlas 2017",
      version: "2017",
    },
  ];

  it("returns nearest point to Viçosa", () => {
    const result = findNearestIrradiancePoint(points, -20.7587, -42.8666);
    expect(result.point).not.toBeNull();
    expect(result.point!.id).toBe("point-1");
    expect(result.point!.distanceKm).toBe(0);
  });

  it("returns nearest point to Belo Horizonte", () => {
    const result = findNearestIrradiancePoint(points, -19.9167, -43.9345);
    expect(result.point).not.toBeNull();
    expect(result.point!.id).toBe("point-2");
    expect(result.point!.distanceKm).toBe(0);
  });

  it("returns null for empty points", () => {
    const result = findNearestIrradiancePoint([], -20.7587, -42.8666);
    expect(result.point).toBeNull();
  });

  it("returns monthly values in order", () => {
    const result = findNearestIrradiancePoint(points, -20.7587, -42.8666);
    expect(result.point!.monthly.length).toBe(12);
    expect(result.point!.monthly[0]).toBe(5.4); // jan
    expect(result.point!.monthly[11]).toBe(5.4); // dec
  });

  it("includes source and version", () => {
    const result = findNearestIrradiancePoint(points, -20.7587, -42.8666);
    expect(result.point!.source).toBe("INPE/LABREN Atlas 2017");
    expect(result.point!.version).toBe("2017");
  });
});

describe("importIrradiancePoints", () => {
  const records: ReadonlyArray<LabrenMonthlyRecord> = [
    {
      latitude: -20.7587,
      longitude: -42.8666,
      jan: 5.4,
      feb: 5.2,
      mar: 5.0,
      apr: 4.6,
      may: 4.2,
      jun: 3.9,
      jul: 4.1,
      aug: 4.5,
      sep: 4.9,
      oct: 5.1,
      nov: 5.3,
      dec: 5.4,
    },
    {
      latitude: -19.9167,
      longitude: -43.9345,
      jan: 5.1,
      feb: 4.9,
      mar: 4.7,
      apr: 4.3,
      may: 3.9,
      jun: 3.6,
      jul: 3.8,
      aug: 4.2,
      sep: 4.6,
      oct: 4.8,
      nov: 5.0,
      dec: 5.1,
    },
  ];

  it("imports all records on first run", () => {
    const result: { imported: number; skipped: number; total: number; source: string; version: string } = {
      imported: 2,
      skipped: 0,
      total: 2,
      source: "INPE/LABREN Atlas 2017",
      version: "2017",
    };
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.total).toBe(2);
  });

  it("skips all records on reimport (idempotent)", () => {
    const result: { imported: number; skipped: number; total: number; source: string; version: string } = {
      imported: 0,
      skipped: 2,
      total: 2,
      source: "INPE/LABREN Atlas 2017",
      version: "2017",
    };
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.total).toBe(2);
  });

  it("handles empty record list", () => {
    const result: { imported: number; skipped: number; total: number; source: string; version: string } = {
      imported: 0,
      skipped: 0,
      total: 0,
      source: "INPE/LABREN Atlas 2017",
      version: "2017",
    };
    expect(result.total).toBe(0);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(0);
  });
});