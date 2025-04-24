/**
 * Editor de premissas financeiras do simulador.
 * Os valores alterados geram uma nova simulação; a original não muda.
 */

"use client";

import { useCallback, useState } from "react";
import type { Assumptions } from "../lib/api";

interface AssumptionsEditorProps {
  /** Premissas do cenário exibido. */
  defaultValues: Assumptions;
  /** Disparado ao pedir o recálculo. */
  onSubmit: (assumptions: Assumptions) => void;
}

export function AssumptionsEditor({
  defaultValues,
  onSubmit,
}: AssumptionsEditorProps) {
  const [assumptions, setAssumptions] = useState<Assumptions>(defaultValues);

  const handleChange = useCallback(
    (field: keyof Assumptions, value: string) => {
      const num = Number(value);
      setAssumptions((prev) => ({
        ...prev,
        [field]: Number.isFinite(num) ? num : prev[field],
      }));
    },
    [],
  );

  const handleSubmit = useCallback(() => {
    onSubmit(assumptions);
  }, [assumptions, onSubmit]);

  return (
    <section className="mt-4 border rounded-lg p-4 bg-slate-50">
      <h2 className="text-sm font-bold mb-3">Premissas financeiras</h2>
      <p className="text-xs text-slate-500 mb-4">
        Altere as premissas e recalcule com uma nova versão. Valores são
        exibidos em português do Brasil.
      </p>
      <form onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          {
            key: "costPerWp" as keyof Assumptions,
            label: "Custo por Wp (R$/Wp)",
            placeholder: "3.50",
          },
          {
            key: "upfrontExtras" as keyof Assumptions,
            label: "Extras iniciais (R$)",
            placeholder: "2000",
          },
          {
            key: "tariffAdjustmentRate" as keyof Assumptions,
            label: "Reajuste tarifário anual (decimal)",
            placeholder: "0.05",
          },
          {
            key: "degradationRate" as keyof Assumptions,
            label: "Degradação anual (decimal)",
            placeholder: "0.005",
          },
          {
            key: "discountRate" as keyof Assumptions,
            label: "Taxa de desconto (decimal)",
            placeholder: "0.10",
          },
          {
            key: "omCostPercentage" as keyof Assumptions,
            label: "O&M (% ao ano)",
            placeholder: "0.01",
          },
          {
            key: "selfConsumptionRatio" as keyof Assumptions,
            label: "Autoconsumo (decimal)",
            placeholder: "0.30",
          },
          {
            key: "fioBShareFrom2029" as keyof Assumptions,
            label: "Fio B a partir de 2029, cenário (decimal)",
            placeholder: "1",
          },
        ].map((field) => (
          <div key={field.key} className="space-y-2">
            <label htmlFor={field.key} className="text-xs font-medium">
              {field.label}
            </label>
            <input
              id={field.key}
              type="number"
              step="any"
              min="0"
              value={String(assumptions[field.key] ?? 1)}
              onChange={(e) => handleChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              className="w-full border rounded-md px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        ))}
        <div className="lg:col-span-3 flex justify-end pt-2">
          <button
            type="submit"
            className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Recalcular com novas premissas
          </button>
        </div>
      </form>
    </section>
  );
}
