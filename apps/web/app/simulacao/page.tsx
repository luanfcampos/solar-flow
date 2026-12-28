/**
 * Página do simulador - fluxo progressivo por passos.
 * Passo 1: localização (CEP, mapa, distribuidora).
 * Passo 2: consumo médio ou 12 mensais, tipo de ligação, geometria do telhado.
 * Persiste o rascunho localmente (localStorage) e restaura após recarregar.
 * Não guarda contato no rascunho.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ViaCepAddress } from "../../lib/viacep";
import { fetchCityCenter } from "../../lib/ibge";
import { CepLookup } from "../../components/cep-lookup";
import { Map } from "../../components/map";
import { DistributorSelect } from "../../components/distributor-select";
import { ConsumptionRoofForm } from "../../components/consumption-roof-form";
import {
  loadDraft,
  saveDraft,
  draftToLocation,
  draftToConsumptionRoofInput,
  type SimulationDraft,
} from "../../lib/draft";
import type { ConsumptionRoofInput } from "../../components/consumption-roof-form";
import { createSimulation } from "../../lib/api";
import { saveRequest } from "../../lib/last-request";

/** Ponto exibido antes da busca do CEP: Viçosa, MG. */
const VICOSA_LAT = "-20.7587";
const VICOSA_LON = "-42.8666";

type Step = "location" | "consumption";

interface FormState {
  cep: string;
  uf: string;
  /** Texto digitado; vazio quando o ponto ainda não foi informado. */
  latitude: string;
  longitude: string;
  distributor: { id: string; codeANEEL: string; name: string; uf: string } | null;
  consumptionRoof?: ConsumptionRoofInput;
}

export default function SimulacaoPage() {
  const [step, setStep] = useState<Step>("location");
  const [form, setForm] = useState<FormState>({
    cep: "",
    uf: "",
    latitude: VICOSA_LAT,
    longitude: VICOSA_LON,
    distributor: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** Só grava o rascunho depois de ler o anterior, para não sobrescrevê-lo. */
  const [hydrated, setHydrated] = useState(false);
  const [pointNotice, setPointNotice] = useState("");
  const lastLookup = useRef(0);
  const router = useRouter();

  const handleLatitudeChange = useCallback((value: string) => {
    setForm((prev) => ({ ...prev, latitude: value }));
  }, []);

  const handleLongitudeChange = useCallback((value: string) => {
    setForm((prev) => ({ ...prev, longitude: value }));
  }, []);

  /** Restaura o rascunho ao montar a página. */
  useEffect(() => {
    const saved = loadDraft();
    setHydrated(true);
    if (!saved) {
      return;
    }
    const { cep, uf, latitude, longitude, distributor } = draftToLocation(saved);
    setForm((prev) => ({
      ...prev,
      cep,
      uf,
      latitude: latitude === undefined ? "" : String(latitude),
      longitude: longitude === undefined ? "" : String(longitude),
      distributor,
    }));
    const consumptionRoof = draftToConsumptionRoofInput(saved);
    if (consumptionRoof && consumptionRoof.connectionType) {
      setForm((prev) => ({
        ...prev,
        consumptionRoof: consumptionRoof as ConsumptionRoofInput,
      }));
    }
    if (uf && distributor) {
      setStep("consumption");
    }
  }, []);

  /** Salva o rascunho sempre que o formulário mudar. */
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const draft: Omit<SimulationDraft, "updatedAt"> = {
      cep: form.cep || undefined,
      uf: form.uf || undefined,
      latitude: form.latitude === "" ? undefined : Number(form.latitude),
      longitude: form.longitude === "" ? undefined : Number(form.longitude),
      distributor: form.distributor,
      consumptionRoof: form.consumptionRoof,
    };
    saveDraft(draft);
  }, [form, hydrated]);

  const handleFinishSimulation = useCallback(
    async (consumptionRoof: ConsumptionRoofInput) => {
      setForm((prev) => ({ ...prev, consumptionRoof }));
      if (!form.distributor) {
        return;
      }
      setSubmitting(true);
      setSubmitError(null);
      try {
        const input = {
          cep: form.cep || undefined,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          distributorId: form.distributor.id,
          connectionType: consumptionRoof.connectionType,
          subgroup: consumptionRoof.subgroup,
          monthlyConsumption: consumptionRoof.monthlyConsumption,
          monthlyConsumptionValues: consumptionRoof.monthlyConsumptionValues,
          roof: consumptionRoof.roof,
        };
        const result = await createSimulation(input);
        saveRequest(result.publicId, input);
        router.push(`/resultado/${result.publicId}`);
      } catch (err) {
        setSubmitting(false);
        setSubmitError(
          err instanceof Error ? err.message : "Não foi possível concluir a simulação.",
        );
      }
    },
    [form, router],
  );

  const handleAddressFound = useCallback(async (address: ViaCepAddress) => {
    const lookup = ++lastLookup.current;
    const city = `${address.localidade}, ${address.uf}`;
    setForm((prev) => ({
      ...prev,
      latitude: "",
      longitude: "",
      uf: address.uf,
      cep: address.cep,
      distributor: prev.distributor?.uf === address.uf ? prev.distributor : null,
    }));
    setPointNotice(`Localizando o centro de ${city}...`);

    const center = await fetchCityCenter(address.ibge);
    if (lookup !== lastLookup.current) return; // outro CEP foi buscado enquanto isso
    if (!center) {
      setPointNotice(`Não foi possível localizar ${city}. Informe a latitude e a longitude do imóvel.`);
      return;
    }
    // O que a pessoa digitou durante a consulta vale mais que a aproximação.
    setForm((prev) =>
      prev.latitude || prev.longitude
        ? prev
        : { ...prev, latitude: String(center.latitude), longitude: String(center.longitude) },
    );
    setPointNotice(
      `Usamos o centro de ${city} como aproximação. Para mais precisão, abra o mapa e clique no local do imóvel.`,
    );
  }, []);

  const handleDistributorChange = useCallback(
    (d: { id: string; codeANEEL: string; name: string; uf: string } | null) => {
      setForm((prev) => ({ ...prev, distributor: d }));
    },
    [],
  );

  const goToLocation = useCallback(() => {
    setStep("location");
  }, []);

  const hasPoint =
    form.latitude !== "" &&
    form.longitude !== "" &&
    Number.isFinite(Number(form.latitude)) &&
    Number.isFinite(Number(form.longitude));
  const canAdvance = Boolean(form.uf && form.distributor && hasPoint);

  const goToConsumption = useCallback(() => {
    if (!canAdvance) {
      return;
    }
    setStep("consumption");
  }, [canAdvance]);

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Simular energia solar</h1>
      <p className="text-slate-600">
        Informe a localização, distribuidora, consumo e telhado para
        dimensionar o sistema.
      </p>

      {/* Navegação de passos */}
      <nav className="flex gap-2 text-sm" aria-label="Passos do simulador">
        <button
          onClick={goToLocation}
          aria-pressed={step === "location"}
          className={`px-3 py-1.5 rounded-md text-sm transition ${
            step === "location"
              ? "bg-blue-600 text-white"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
          }`}
        >
          1. Localização
        </button>
        <button
          onClick={goToConsumption}
          disabled={!canAdvance}
          aria-pressed={step === "consumption"}
          className={`px-3 py-1.5 rounded-md text-sm transition disabled:opacity-50 ${
            step === "consumption"
              ? "bg-blue-600 text-white"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
          }`}
        >
          2. Consumo e telhado
        </button>
      </nav>

      {step === "location" && (
        <section className="border rounded-lg p-4 bg-slate-50">
          <h2 className="text-sm font-bold mb-3">1. Localização</h2>
          <CepLookup onAddressFound={(address) => void handleAddressFound(address)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <div>
              <label htmlFor="latitude" className="text-xs font-medium block mb-1">
                Latitude
              </label>
              <input
                id="latitude"
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => handleLatitudeChange(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="longitude" className="text-xs font-medium block mb-1">
                Longitude
              </label>
              <input
                id="longitude"
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => handleLongitudeChange(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <p role="status" className="text-sm text-slate-600 mt-2">
            {pointNotice}
          </p>
          {hasPoint && (
            <Map
              latitude={Number(form.latitude)}
              longitude={Number(form.longitude)}
              label="Local selecionado"
              onPick={(latitude, longitude) =>
                setForm((prev) => ({
                  ...prev,
                  latitude: String(latitude),
                  longitude: String(longitude),
                }))
              }
            />
          )}
        </section>
      )}

      {step === "location" && (
        <section className="border rounded-lg p-4 bg-slate-50">
          <h2 className="text-sm font-bold mb-3">2. Distribuidora</h2>
          <p className="text-sm text-slate-600 mb-2">
            UF identificada: {form.uf ? <strong>{form.uf}</strong> : "aguardando CEP..."}
          </p>
          <DistributorSelect
            uf={form.uf || undefined}
            value={form.distributor?.id ?? null}
            onChange={handleDistributorChange}
          />
          {form.distributor && (
            <p className="mt-2 text-sm text-green-700">
              Selecionada: {form.distributor.codeANEEL} - {form.distributor.name}
            </p>
          )}
        </section>
      )}

      {step === "location" && (
        <div className="flex justify-end">
          <button
            onClick={goToConsumption}
            disabled={!canAdvance}
            className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Avançar para consumo e telhado
          </button>
        </div>
      )}

      {step === "consumption" && (
        <section className="border rounded-lg p-4 bg-slate-50">
          <ConsumptionRoofForm
            defaultValues={form.consumptionRoof}
            onSubmit={(input) => {
              void handleFinishSimulation(input);
            }}
            submitLabel="Concluir simulação"
            submitting={submitting}
          />
          {submitError && (
            <p className="mt-2 text-sm text-red-600" role="alert">
              {submitError}
            </p>
          )}
        </section>
      )}

      {step === "consumption" && (
        <div className="flex justify-start">
          <button
            onClick={goToLocation}
            className="px-4 py-2 text-sm rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Voltar à localização
          </button>
        </div>
      )}
    </main>
  );
}
