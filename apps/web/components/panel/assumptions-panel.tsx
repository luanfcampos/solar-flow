"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";

import { staffJson } from "../../lib/staff";

// Os percentuais são exibidos como fração, o mesmo formato gravado.
const FIELDS = {
  costPerWp: "Custo por Wp instalado (R$)",
  upfrontExtras: "Custos extras iniciais (R$)",
  tariffAdjustmentRate: "Reajuste tarifário anual (0,05 = 5%)",
  degradationRate: "Degradação anual dos módulos (fração)",
  discountRate: "Taxa de desconto anual (fração)",
  omCostPercentage: "Manutenção anual sobre o investimento (fração)",
  analysisYears: "Anos de análise",
  selfConsumptionRatio: "Autoconsumo simultâneo (fração)",
  emissionFactor: "Fator de emissão (tCO₂/MWh)",
} as const;

type Field = keyof typeof FIELDS;

type Version = Record<Field, number> & {
  id: string;
  version: string;
  active: boolean;
  createdAt: string;
};

export function AssumptionsPanel({ canPublish }: { canPublish: boolean }) {
  const client = useQueryClient();
  const versions = useQuery({
    queryKey: ["assumptions"],
    queryFn: () => staffJson<Version[]>("/admin/assumptions"),
  });
  const publish = useMutation({
    mutationFn: (values: Partial<Record<Field, number>>) =>
      staffJson<{ version: string }>("/admin/assumptions", {
        method: "PUT",
        body: JSON.stringify(values),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["assumptions"] }),
  });

  if (versions.isPending) return <p>Carregando premissas...</p>;
  if (versions.isError) return <p role="alert" className="text-red-700">{versions.error.message}</p>;

  const active = versions.data.find((v) => v.active);
  if (!active) return <p>Nenhuma versão de premissas ativa.</p>;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    publish.mutate(
      Object.fromEntries(Object.keys(FIELDS).map((key) => [key, Number(data.get(key))])),
    );
  }

  return (
    <section aria-label="Premissas" className="space-y-4">
      <p>Versão ativa: <strong>{active.version}</strong></p>
      {!canPublish && <p className="text-sm">Somente o administrador publica novas versões.</p>}
      <form key={active.id} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {Object.entries(FIELDS).map(([name, label]) => (
          <label key={name} className="text-sm font-medium">
            {label}
            <input name={name} type="number" step={name === "analysisYears" ? 1 : "any"} min="0"
              required readOnly={!canPublish} defaultValue={active[name as Field]}
              className="mt-1 block w-full rounded-md border px-3 py-2" />
          </label>
        ))}
        {canPublish && (
          <button type="submit" disabled={publish.isPending}
            className="rounded-md bg-blue-700 px-4 py-2 text-white disabled:opacity-60 sm:col-span-2">
            Publicar nova versão
          </button>
        )}
      </form>
      <p role="status" className="text-sm">
        {publish.isSuccess && `Versão ${publish.data.version} publicada.`}
        {publish.isError && publish.error.message}
      </p>
      <h2 className="font-semibold">Histórico</h2>
      <ul className="text-sm">
        {versions.data.map((v) => (
          <li key={v.id}>
            {v.version} · {new Date(v.createdAt).toLocaleDateString("pt-BR")}
            {v.active && " · ativa"}
          </li>
        ))}
      </ul>
    </section>
  );
}
