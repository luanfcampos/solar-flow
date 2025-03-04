/**
 * LABREN (INPE) solar irradiation data importer.
 * Imports the Atlas Brasileiro de Energia Solar grid with 12 monthly values.
 * Idempotent: skips points that already exist with the same source/version.
 * Does NOT redistribute the full source file - only stores imported points.
 */

import type { PrismaClient } from "@prisma/client";

/** Raw monthly irradiance record from LABREN source */
export interface LabrenMonthlyRecord {
  latitude: number;
  longitude: number;
  jan: number;
  feb: number;
  mar: number;
  apr: number;
  may: number;
  jun: number;
  jul: number;
  aug: number;
  sep: number;
  oct: number;
  nov: number;
  dec: number;
}

/** Result of importing irradiation points */
export interface ImportResult {
  imported: number;
  skipped: number;
  total: number;
  source: string;
  version: string;
}

/**
 * Haversine distance between two points in kilometers.
 * Used to find the nearest valid irradiance point.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Finds the nearest valid irradiance point to a given location.
 * Uses Haversine distance for geographical calculation.
 *
 * @param points - Available irradiance points
 * @param targetLat - Target latitude
 * @param targetLon - Target longitude
 * @returns Nearest point with distance, or null if no points
 */
export function findNearestIrradiancePoint(
  points: ReadonlyArray<{
    id: string;
    latitude: number;
    longitude: number;
    jan: number;
    feb: number;
    mar: number;
    apr: number;
    may: number;
    jun: number;
    jul: number;
    aug: number;
    sep: number;
    oct: number;
    nov: number;
    dec: number;
    source: string;
    version: string;
  }>,
  targetLat: number,
  targetLon: number
): {
  point: {
    id: string;
    latitude: number;
    longitude: number;
    monthly: ReadonlyArray<number>;
    source: string;
    version: string;
    distanceKm: number;
  } | null;
} {
  if (points.length === 0) return { point: null };

  let nearest: {
    point: typeof points[0];
    distance: number;
  } | null = null;

  for (const point of points) {
    const distance = haversineDistanceKm(
      targetLat,
      targetLon,
      point.latitude,
      point.longitude
    );
    if (nearest === null || distance < nearest.distance) {
      nearest = { point, distance };
    }
  }

  // TypeScript narrowing: points.length > 0 guarantees nearest is not null
  if (nearest === null) {
    // This is unreachable because we return early when points.length === 0
    return { point: null };
  }

  return {
    point: {
      id: nearest.point.id,
      latitude: nearest.point.latitude,
      longitude: nearest.point.longitude,
      monthly: [
        nearest.point.jan,
        nearest.point.feb,
        nearest.point.mar,
        nearest.point.apr,
        nearest.point.may,
        nearest.point.jun,
        nearest.point.jul,
        nearest.point.aug,
        nearest.point.sep,
        nearest.point.oct,
        nearest.point.nov,
        nearest.point.dec,
      ],
      source: nearest.point.source,
      version: nearest.point.version,
      distanceKm: nearest.distance,
    },
  };
}

/**
 * Imports irradiation points into the database idempotently.
 * Points are identified by source + version + coordinates.
 * Skips points that already exist.
 *
 * @param prisma - Prisma client
 * @param records - Raw LABREN records
 * @param source - Source identifier (e.g., "INPE/LABREN Atlas 2017")
 * @param version - Data version
 * @returns Import result
 */
export async function importIrradiancePoints(
  prisma: PrismaClient,
  records: ReadonlyArray<LabrenMonthlyRecord>,
  source: string,
  version: string
): Promise<ImportResult> {
  let imported = 0;
  let skipped = 0;

  for (const record of records) {
    const existing = await prisma.irradiancePoint.findFirst({
      where: {
        source,
        version,
        latitude: record.latitude,
        longitude: record.longitude,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.irradiancePoint.create({
      data: {
        id: `${source}-${version}-${record.latitude.toFixed(7)}-${record.longitude.toFixed(7)}`,
        latitude: record.latitude,
        longitude: record.longitude,
        source,
        version,
        jan: record.jan,
        feb: record.feb,
        mar: record.mar,
        apr: record.apr,
        may: record.may,
        jun: record.jun,
        jul: record.jul,
        aug: record.aug,
        sep: record.sep,
        oct: record.oct,
        nov: record.nov,
        dec: record.dec,
      },
    });
    imported++;
  }

  return {
    imported,
    skipped,
    total: records.length,
    source,
    version,
  };
}