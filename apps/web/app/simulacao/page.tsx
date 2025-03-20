/**
 * Página do simulador - fluxo progressivo por passos.
 * Passo 1: localização (CEP, mapa, distribuidora).
 * Passo 2: consumo médio ou 12 mensais, tipo de ligação, geometria do telhado.
 * Persiste o rascunho localmente (localStorage) e restaura após recarregar.
 * Não guarda contato no rascunho.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ViaCepAddress } from "../../lib/viacep";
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

/** Centro de Viçosa, MG, usado como aproximação quando não há coordenadas. */
const VICOSA_LAT = -20.7587;
const VICOSA_LON = -42.8666;

type Step = "location" | "consumption";

interface FormState {
  cep: string;
  uf: string;
  latitude: number;
  longitude: number;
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
  const router = useRouter();

  const handleLatitudeChange = useCallback((value: string) => {
    setForm((prev) => ({
      ...prev,
      latitude: parseFloat(value) || VICOSA_LAT,
    }));
  }, []);

  const handleLongitudeChange = useCallback((value: string) => {
    setForm((prev) => ({
      ...prev,
      longitude: parseFloat(value) || VICOSA_LON,
    }));
  }, []);

  /** Restaura o rascunho ao montar a página. */
  useEffect(() => {
    const saved = loadDraft();
    if (!saved) {
      return;
    }
    const { cep, uf, latitude, longitude, distributor } = draftToLocation(saved);
    setForm((prev) => ({
      ...prev,
      cep,
      uf,
      latitude,
      longitude,
      distributor,
    }));
    const consumptionRoof = draftToConsumptionRoofInput(saved);
    if (consumptionRoof && consumptionRoof.connectionType) {
      setForm((prev) => ({
        ...prev,
        consumptionRoof: consumptionRoof as ConsumptionRoofInput,
      }));
    }
    setStep("consumption");
  }, []);

  /** Salva o rascunho sempre que o formulário mudar. */
  useEffect(() => {
    const draft: Omit<SimulationDraft, "updatedAt"> = {
      cep: form.cep || undefined,
      uf: form.uf || undefined,
      latitude: form.latitude,
      longitude: form.longitude,
      distributor: form.distributor,
      consumptionRoof: form.consumptionRoof,
    };
    saveDraft(draft);
  }, [form]);

  const handleFinishSimulation = useCallback(async () => {
    if (!form.consumptionRoof || !form.distributor) {
      return;
    }
    setSubmitting(true);
    try {
      const input = {
        cep: form.cep || undefined,
        latitude: form.latitude,
        longitude: form.longitude,
        distributorId: form.distributor.id,
        connectionType: form.consumptionRoof.connectionType,
        monthlyConsumption: form.consumptionRoof.monthlyConsumption,
        monthlyConsumptionValues: form.consumptionRoof.monthlyConsumptionValues,
        roof: {
          azimuth: form.consumptionRoof.roof.azimuth,
          tilt: form.consumptionRoof.roof.tilt,
          availableArea: form.consumptionRoof.roof.availableArea,
        },
      };
      const result = await createSimulation(input);
      void router.push(`/resultado/${result.publicId}`);
    } catch {
      setSubmitting(false);
      // Erro tratado pelo componente de erro da API; aqui apenas reinicia o botão.
    }
  }, [form, router]);

  const handleAddressFound = useCallback((address: ViaCepAddress) => {
    setForm((prev) => ({ ...prev, uf: address.uf, cep: address.cep }));
  }, []);

  const handleDistributorChange = useCallback(
    (d: { id: string; codeANEEL: string; name: string; uf: string } | null) => {
      setForm((prev) => ({ ...prev, distributor: d }));
    },
    [],
  );

  const handleConsumptionRoofChange = useCallback((input: ConsumptionRoofInput) => {
    setForm((prev) => ({ ...prev, consumptionRoof: input }));
  }, []);

  const goToLocation = useCallback(() => {
    setStep("location");
  }, []);

  const goToConsumption = useCallback(() => {
    if (!form.uf || !form.distributor) {
      return;
    }
    setStep("consumption");
  }, [form.uf, form.distributor]);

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
          disabled={!form.uf || !form.distributor}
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
          <CepLookup onAddressFound={handleAddressFound} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <div>
              <label htmlFor="latitude" className="text-xs font-medium block mb-1">
                Latitude
              </label>
              <input
                id="latitude"
                type="number"
                step="any"
                value={form.latitude.toFixed(4)}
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
                value={form.longitude.toFixed(4)}
                onChange={(e) => handleLongitudeChange(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <Map latitude={form.latitude} longitude={form.longitude} label="Local selecionado" />
        </section>
      )}

      {step === "location" && form.distributor && (
        <section className="border rounded-lg p-4 bg-slate-50">
          <h2 className="text-sm font-bold mb-3">2. Distribuidora</h2>
          <p className="text-sm text-slate-600 mb-2">
            UF identificada:{form.uf ? ` <strong>{form.uf}</strong>` : " aguardando CEP..."}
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
            disabled={!form.uf || !form.distributor}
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
            onChange={handleConsumptionRoofChange}
            submitLabel="Concluir simulação"
          />
        </section>
      )}

      {step === "consumption" && (
        <div className="flex justify-between items-center">
          <button
            onClick={goToLocation}
            className="px-4 py-2 text-sm rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Voltar à localização
          </button>
          <button
            onClick={() => {
              void handleFinishSimulation();
            }}
            disabled={!form.consumptionRoof || submitting}
            className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {submitting ? "Enviando..." : "Concluir simulação"}
          </button>
        </div>
      )}
    </main>
  );
}
