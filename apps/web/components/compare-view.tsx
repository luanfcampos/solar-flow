"use client";

import { useEffect, useState } from "react";
import { getSimulation, type SimulationDto } from "../lib/api";
import { ScenarioComparison } from "./scenario-comparison";

/** Carrega os cenários públicos e mostra carregamento, erro ou comparação. */
export function CompareView({ ids }: { ids: ReadonlyArray<string> }) {
  const [scenarios, setScenarios] = useState<ReadonlyArray<SimulationDto>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Texto estável: um array novo a cada render reiniciaria a busca sem fim.
  const key = ids.join(",");

  useEffect(() => {
    let active = true;
    setError(null);
    if (!key) {
      setLoading(false);
      setError("Informe pelo menos um ID público de simulação.");
      return;
    }
    setLoading(true);
    Promise.all(key.split(",").map((id) => getSimulation(id)))
      .then((results) => active && setScenarios(results))
      .catch(
        (err: unknown) =>
          active &&
          setError(err instanceof Error ? err.message : "Falha ao carregar simulações."),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [key]);

  return (
    <main className="max-w-5xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Comparar simulações</h1>
      <p className="text-slate-600">
        Comparação de até três cenários fotovoltaicos por URL pública. Cada
        ID é um UUID opaco sem dados de contato ou endereço preciso.
      </p>
      {loading ? (
        <p className="text-slate-600">Carregando comparação...</p>
      ) : error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <ScenarioComparison scenarios={scenarios} />
      )}
    </main>
  );
}
