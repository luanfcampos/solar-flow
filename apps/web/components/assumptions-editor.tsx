/**
 * Editor de premissas financeiras do simulador.
 * Permite editar custo por Wp, degradação, taxa de desconto, anos de análise,
 * autoconsumo e fator de emissão. É um editor local: não persiste no
 * backend (a publicação de premissas é feita pelo admin).
 */

"use client";

import { useCallback, useState } from "react";

/** Premissas financeiras editáveis. */
export interface FinancialAssumptions {
  /** Custo por Wp instalado (R$/Wp). */
  costPerWp: number;
  /** Extras de custo inicial (R$). */
  upfrontExtras: number;
  /** Taxa de reajuste tarifário anual (decimal, ex: 0.05). */
  tariffAdjustmentRate: number;
  /** Taxa de degradação dos módulos ao ano (decimal, ex: 0.005). */
  degradationRate: number;
  /** Taxa de desconto para VPL (decimal, ex: 0.10). */
  discountRate: number;
  /** Custo de O&M (% do investimento ao ano). */
  omCostPercentage: number;
  /** Anos de análise. */
  analysisYears: number;
  /** Razão de autoconsumo simultâneo (decimal, ex: 0.3). */
  selfConsumptionRatio: number;
  /** Fator de emissão (tCO₂/MWh). */
  emissionFactor: number;
}

/** Premissas padrão (demonstração). */
export const DEFAULT_ASSUMPTIONS: FinancialAssumptions = {
  costPerWp: 3.5,
  upfrontExtras: 2000,
  tariffAdjustmentRate: 0.05,
  degradationRate: 0.005,
  discountRate: 0.10,
  omCostPercentage: 0.01,
  analysisYears: 25,
  selfConsumptionRatio: 0.30,
  emissionFactor: 0.0856,
};

interface AssumptionsEditorProps {
  /** Premissas atuais (opcional). */
  defaultValues?: Partial<FinancialAssumptions>;
  /** Disparado quando as premissas são alteradas. */
  onChange?: (assumptions: FinancialAssumptions) => void;
}

export function AssumptionsEditor({
  defaultValues,
  onChange,
}: AssumptionsEditorProps) {
  const [assumptions, setAssumptions] = useState<FinancialAssumptions>({
    ...DEFAULT_ASSUMPTIONS,
    ...defaultValues,
  });

  const handleChange = useCallback(
    (field: keyof FinancialAssumptions, value: string) => {
      const num = Number(value);
      setAssumptions((prev) => ({
        ...prev,
        [field]:
          field === "analysisYears"
            ? Math.max(1, Math.round(num))
            : Number.isFinite(num)
              ? num
              : prev[field],
      }));
    },
    [],
  );

  const handleSubmit = useCallback(() => {
    onChange?.(assumptions);
  }, [assumptions, onChange]);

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
            key: "costPerWp" as keyof FinancialAssumptions,
            label: "Custo por Wp (R$/Wp)",
            placeholder: "3.50",
          },
          {
            key: "upfrontExtras" as keyof FinancialAssumptions,
            label: "Extras iniciais (R$)",
            placeholder: "2000",
          },
          {
            key: "tariffAdjustmentRate" as keyof FinancialAssumptions,
            label: "Reajuste tarifário anual (decimal)",
            placeholder: "0.05",
          },
          {
            key: "degradationRate" as keyof FinancialAssumptions,
            label: "Degradação anual (decimal)",
            placeholder: "0.005",
          },
          {
            key: "discountRate" as keyof FinancialAssumptions,
            label: "Taxa de desconto (decimal)",
            placeholder: "0.10",
          },
          {
            key: "omCostPercentage" as keyof FinancialAssumptions,
            label: "O&M (% ao ano)",
            placeholder: "0.01",
          },
          {
            key: "analysisYears" as keyof FinancialAssumptions,
            label: "Anos de análise",
            placeholder: "25",
          },
          {
            key: "selfConsumptionRatio" as keyof FinancialAssumptions,
            label: "Autoconsumo (decimal)",
            placeholder: "0.30",
          },
          {
            key: "emissionFactor" as keyof FinancialAssumptions,
            label: "Fator de emissão (tCO₂/MWh)",
            placeholder: "0.0856",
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
              value={String(assumptions[field.key])}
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
