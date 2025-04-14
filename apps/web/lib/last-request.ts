/**
 * Guarda no navegador os dados enviados em cada simulação (sem contato), para
 * recalcular o cenário com outras premissas.
 */

import type { CreateSimulationInput } from "./api";

const key = (publicId: string): string => `solarflow:request:${publicId}`;

export function saveRequest(publicId: string, input: CreateSimulationInput): void {
  try {
    window.localStorage.setItem(key(publicId), JSON.stringify(input));
  } catch {
    // armazenamento indisponível: apenas não será possível recalcular
  }
}

export function loadRequest(publicId: string): CreateSimulationInput | null {
  try {
    const raw = window.localStorage.getItem(key(publicId));
    return raw ? (JSON.parse(raw) as CreateSimulationInput) : null;
  } catch {
    return null;
  }
}
