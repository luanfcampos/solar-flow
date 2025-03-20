/**
 * Página de comparação pública de cenários.
 * Aceita até três IDs públicos (UUID opaco) via query param `ids`
 * (ex: /comparar?id=aaa&id=bbb&id=ccc) e exibe o comparador lado a lado.
 * Não expõe endereço preciso, contato, coordenadas privadas nem dados
 * administrativos.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { getSimulation, type SimulationDto } from "../../lib/api";
import { ScenarioComparison } from "../../components/scenario-comparison";

interface ComparePageProps {
  searchParams: { id?: string | string[] };
}

export default function ComparePage({ searchParams }: ComparePageProps) {
  const rawIds = searchParams.id;
  const ids = Array.isArray(rawIds) ? rawIds : rawIds ? [rawIds] : [];
  const publicIds = ids.slice(0, 3);

  const [scenarios, setScenarios] = useState<ReadonlyArray<SimulationDto>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchScenarios = useCallback(async () => {
    if (publicIds.length === 0) {
      setLoading(false);
      setError("Informe pelo menos um ID público de simulação.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(
        publicIds.map((id) => getSimulation(id)),
      );
      setScenarios(results);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao carregar simulações.",
      );
    } finally {
      setLoading(false);
    }
  }, [publicIds]);

  useEffect(() => {
    void fetchScenarios();
  }, [fetchScenarios]);

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <p className="text-slate-600">Carregando comparação...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Comparar simulações</h1>
      <p className="text-slate-600">
        Comparação de até três cenários fotovoltaicos por URL pública. Cada
        ID é um UUID opaco sem dados de contato ou endereço preciso.
      </p>
      <ScenarioComparison scenarios={scenarios} />
    </main>
  );
}
