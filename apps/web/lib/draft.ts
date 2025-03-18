/**
 * Persistência local de rascunhos do simulador.
 * O rascunho armazena apenas dados técnicos para dimensionamento:
 * localização, distribuidora, consumo e telhado.
 * Nunca armazena dados de contato (nome, e-mail, telefone).
 */

import type { ViaCepAddress } from "./viacep";
import type { ConsumptionRoofInput } from "../components/consumption-roof-form";

const DRAFT_KEY = "solarflow:draft";

/** Conteúdo do rascunho salvo no localStorage. */
export interface SimulationDraft {
  /** CEP informado (opcional). */
  cep?: string;
  /** UF identificada. */
  uf?: string;
  /** Latitude. */
  latitude?: number;
  /** Longitude. */
  longitude?: number;
  /** Distribuidora selecionada. */
  distributor?: {
    id: string;
    codeANEEL: string;
    name: string;
    uf: string;
  } | null;
  /** Entradas de consumo e telhado. */
  consumptionRoof?: ConsumptionRoofInput;
  /** Marca de tempo da última atualização. */
  updatedAt: string;
}

/** Verifica se o localStorage está disponível. */
export function isLocalStorageAvailable(): boolean {
  try {
    const key = "__solarflow_ls_test__";
    localStorage.setItem(key, key);
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Carrega o rascunho do localStorage, se existir e for válido. */
export function loadDraft(): SimulationDraft | null {
  if (!isLocalStorageAvailable()) {
    return null;
  }
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as SimulationDraft;
    if (!parsed || !parsed.updatedAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Salva o rascunho no localStorage. */
export function saveDraft(draft: Omit<SimulationDraft, "updatedAt">): void {
  if (!isLocalStorageAvailable()) {
    return;
  }
  const payload: SimulationDraft = {
    ...draft,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Falha silenciosa: persistência local é best-effort.
  }
}

/** Remove o rascunho do localStorage. */
export function clearDraft(): void {
  if (!isLocalStorageAvailable()) {
    return;
  }
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Falha silenciosa.
  }
}

/** Extrai os dados do rascunho para pré-preencher o formulário de consumo/telhado. */
export function draftToConsumptionRoofInput(
  draft: SimulationDraft | null,
): Partial<ConsumptionRoofInput> | null {
  if (!draft?.consumptionRoof) {
    return null;
  }
  return draft.consumptionRoof;
}

/** Extrai os dados de localização do rascunho. */
export function draftToLocation(draft: SimulationDraft | null) {
  if (!draft) {
    return { cep: "", uf: "", latitude: -20.7587, longitude: -42.8666, distributor: null };
  }
  return {
    cep: draft.cep ?? "",
    uf: draft.uf ?? "",
    latitude: draft.latitude ?? -20.7587,
    longitude: draft.longitude ?? -42.8666,
    distributor: draft.distributor ?? null,
  };
}

/** Extrai o endereço ViaCEP do rascunho, se houver. */
export function draftToViaCepAddress(
  draft: SimulationDraft | null,
): ViaCepAddress | null {
  if (!draft || !draft.cep) {
    return null;
  }
  return {
    cep: draft.cep,
    logradouro: "",
    complemento: "",
    bairro: "",
    localidade: "",
    uf: draft.uf ?? "",
    ibge: "",
  } as ViaCepAddress;
}
