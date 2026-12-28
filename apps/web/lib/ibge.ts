/** Centro do território de um município, pela API de malhas do IBGE. */

export interface Point {
  latitude: number;
  longitude: number;
}

const TIMEOUT_MS = 8000;

/** Devolve null quando o código é inválido ou o IBGE não responde. */
export async function fetchCityCenter(ibgeCode: string): Promise<Point | null> {
  if (!/^\d{7}$/.test(ibgeCode)) return null;
  try {
    const res = await fetch(
      `https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${ibgeCode}/metadados`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    const [city] = (await res.json()) as Array<{ centroide?: Partial<Point> }>;
    const { latitude, longitude } = city?.centroide ?? {};
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { latitude: latitude!, longitude: longitude! }
      : null;
  } catch {
    return null;
  }
}
