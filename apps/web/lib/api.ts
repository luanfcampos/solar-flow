/**
 * API client for SolarFlow backend.
 * Reads the base URL from NEXT_PUBLIC_API_URL and defaults to the local API.
 * All responses are parsed as JSON; non-OK statuses throw.
 */

const API_URL = (process.env["NEXT_PUBLIC_API_URL"] as string | undefined) ?? "http://localhost:3333";

/** Distributor exposed by the public API. */
export interface DistributorDto {
  id: string;
  codeANEEL: string;
  name: string;
  uf: string;
}

/** Public simulation result returned by the API. */
export interface SimulationDto {
  publicId: string;
  calculationVersion: string;
  targetKwp: string;
  installedKwp: string;
  modules: number;
  requiredArea: string;
  availableArea?: string;
  fits: boolean;
  areaShortfall?: string;
  annualSpecificYield: string;
  monthlyGeneration: ReadonlyArray<string>;
  annualGeneration: string;
  annualTargetConsumption: string;
  totalInvestment: string;
  simplePaybackYear: number | null;
  npv: string;
  irr: number | null;
  firstYearSavings: string;
  annualAvoidedEmissions: string;
  monthlyConsumption: ReadonlyArray<number>;
  discountedPaybackYear: number | null;
  cashFlows: ReadonlyArray<{ year: number; netCashFlow: string; cumulativeCashFlow: string }>;
  cumulativeAvoidedEmissions: string;
  emissionSource: string;
  tariffSource: string;
  assumptions?: Assumptions;
  irradianceSource: string;
  irradianceVersion: string;
  irradianceDistanceKm: number;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}/v1${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    let message = `Erro ${res.status} na API.`;
    try {
      const body = JSON.parse(text) as { message?: string | string[] };
      if (body.message) message = String(body.message);
    } catch {
      // resposta sem JSON
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

/** Lista distribuidoras, opcionalmente filtradas por UF. */
export async function listDistributors(uf?: string): Promise<DistributorDto[]> {
  const qs = uf ? `?uf=${encodeURIComponent(uf)}` : "";
  return request<DistributorDto[]>(`/distributors${qs}`);
}

/** Input for creating a simulation. */
export interface Assumptions {
  costPerWp: number;
  upfrontExtras: number;
  tariffAdjustmentRate: number;
  degradationRate: number;
  discountRate: number;
  omCostPercentage: number;
  selfConsumptionRatio: number;
  fioBShareFrom2029?: number;
}

export interface CreateSimulationInput {
  assumptions?: Partial<Assumptions>;
  cep?: string;
  latitude: number;
  longitude: number;
  distributorId?: string;
  connectionType: "monofasico" | "bifasico" | "trifasico";
  subgroup?: "B1" | "B3";
  limitToArea?: boolean;
  monthlyConsumption?: number;
  monthlyConsumptionValues?: ReadonlyArray<number>;
  roof: {
    azimuth: number;
    tilt: number;
    availableArea?: number;
  };
  module?: { wp: number; area: number };
}

/** Recalcula, salva e retorna o resultado público de uma simulação. */
export async function createSimulation(
  input: CreateSimulationInput,
): Promise<SimulationDto> {
  return request<SimulationDto>("/simulations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Reabre o resultado público congelado de uma simulação anterior. */
export async function getSimulation(publicId: string): Promise<SimulationDto> {
  return request<SimulationDto>(`/simulations/${encodeURIComponent(publicId)}`);
}

/** Status de uma proposta (pending, sent, downloaded, expired). */
export interface ProposalStatusDto {
  id: string;
  status: string;
  downloadToken?: string;
  expiresAt?: string;
  createdAt: string;
}

/** Consulta o status de uma proposta por ID. */
export async function getProposalStatus(id: string, token?: string): Promise<ProposalStatusDto> {
  const qs = token ? `?token=${encodeURIComponent(token)}` : "";
  return request<ProposalStatusDto>(`/proposals/${encodeURIComponent(id)}/status${qs}`);
}

/** Autoriza o download e devolve o endereço temporário do PDF. */
export async function getProposalDownloadUrl(id: string, token: string): Promise<string> {
  const { url } = await request<{ url: string }>(
    `/proposals/${encodeURIComponent(id)}/download?token=${encodeURIComponent(token)}`,
  );
  return url.startsWith("/") ? `${API_URL}${url}` : url;
}

/** Input para criar um lead (pedido de proposta). */
export interface CreateLeadInput {
  name: string;
  email: string;
  phone: string;
  consent: boolean;
  consentVersion: string;
  /** ID público da simulação de origem. */
  simulationId?: string;
  turnstileToken?: string;
}

/** Resposta da criação de lead. */
export interface CreateLeadResponseDto {
  lead: {
    id: string;
    name: string;
    email: string;
    phone: string;
    consent: boolean;
    consentAt: string;
    consentVersion: string;
    status: string;
    retentionUntil: string;
    createdAt: string;
  };
  proposal: {
    id: string;
    status: string;
    idempotencyKey: string;
  };
}

/** Registra um pedido de proposta com consentimento explícito. */
export async function createLead(
  input: CreateLeadInput,
  idempotencyKey: string,
): Promise<CreateLeadResponseDto> {
  return request<CreateLeadResponseDto>("/leads", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}
