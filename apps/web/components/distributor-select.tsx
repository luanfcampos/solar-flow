/**
 * Seleção de distribuidora de energia.
 * Consulta a API por UF (via TanStack Query) e exibe um seletor.
 * Sem dados de contato: apenas código ANEEL, nome e UF.
 */

"use client";

import { useEffect, useState } from "react";
import { useDistributors } from "../lib/queries";
import type { DistributorDto } from "../lib/api";

interface DistributorSelectProps {
  /** UF para filtrar distribuidoras (ex: "MG") */
  uf?: string;
  /** Distribuidora selecionada */
  value?: string | null;
  /** Disparado quando o usuário escolhe uma distribuidora */
  onChange?: (distributor: DistributorDto | null) => void;
  /** Rótulo do campo */
  label?: string;
}

export function DistributorSelect({
  uf,
  value,
  onChange,
  label = "Distribuidora de energia",
}: DistributorSelectProps) {
  const { data: distributors = [], isLoading, error } = useDistributors(uf);
  const [selectedId, setSelectedId] = useState<string | null>(value ?? null);

  useEffect(() => {
    setSelectedId(value ?? null);
  }, [value]);

  const handleChange = (next: string) => {
    const found = distributors.find((d) => d.id === next) ?? null;
    setSelectedId(found ? next : null);
    onChange?.(found);
  };

  if (error) {
    return (
      <p className="text-sm text-red-600" role="alert">
        Não foi possível carregar as distribuidoras.
      </p>
    );
  }

  return (
    <section className="mt-4 space-y-2">
      <label htmlFor="distributor-select" className="text-sm font-medium">
        {label}
      </label>
      <select
        id="distributor-select"
        value={selectedId ?? ""}
        onChange={(e) => handleChange(e.target.value)}
        disabled={isLoading || !uf || distributors.length === 0}
        className="flex-1 border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
      >
        <option value="">Selecione uma distribuidora</option>
        {distributors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.codeANEEL} - {d.name} ({d.uf})
          </option>
        ))}
      </select>
      {isLoading && (
        <p className="text-xs text-slate-500">Carregando distribuidoras...</p>
      )}
      {!isLoading && !error && distributors.length === 0 && uf && (
        <p className="text-xs text-slate-500">
          Nenhuma distribuidora encontrada para {uf}.
        </p>
      )}
    </section>
  );
}
