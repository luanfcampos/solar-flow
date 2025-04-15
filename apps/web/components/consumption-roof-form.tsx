/**
 * Formulário de consumo médio (ou 12 mensais), tipo de ligação e geometria do
 * telhado. Não coleta dados de contato: apenas informações técnicas para
 * dimensionamento do sistema fotovoltaico.
 */

"use client";

import { useCallback, useState } from "react";

/** Tipo de ligação do grupo B (REN 1000 Art. 291). */
export type ConnectionType = "monofasico" | "bifasico" | "trifasico";

/** Disponibilidade mínima de faturamento por tipo de ligação (kWh/mês). */
export const AVAILABILITY_FLOOR: Record<ConnectionType, number> = {
  monofasico: 30,
  bifasico: 50,
  trifasico: 100,
};

/** Geometria do telhado informada pelo usuário. */
export interface RoofGeometry {
  /** Azimute em graus (0 = Norte, 90 = Leste, 180 = Sul, 270 = Oeste). */
  azimuth: number;
  /** Inclinação em graus (0 = horizontal, 90 = vertical). */
  tilt: number;
  /** Área útil disponível em m² (opcional). */
  availableArea?: number;
}

/** Entradas de consumo e telhado para o dimensionamento. */
export interface ConsumptionRoofInput {
  /** Consumo médio mensal em kWh, ou undefined quando se usam 12 valores. */
  monthlyConsumption?: number;
  /** Doze valores mensais de consumo em kWh (alternativa ao médio). */
  monthlyConsumptionValues?: ReadonlyArray<number>;
  /** Tipo de ligação. */
  connectionType: ConnectionType;
  /** Subgrupo tarifário: B1 residencial ou B3 comércio. */
  subgroup?: "B1" | "B3";
  /** Geometria do telhado. */
  roof: RoofGeometry;
}

interface ConsumptionRoofFormProps {
  /** Valores iniciais do formulário (opcional, vindo do rascunho). */
  defaultValues?: Partial<ConsumptionRoofInput>;
  /** Disparado ao enviar um formulário válido. */
  onSubmit?: (input: ConsumptionRoofInput) => void;
  /** Rótulo do botão de envio. */
  submitLabel?: string;
  /** Envio em andamento. */
  submitting?: boolean;
}

export function ConsumptionRoofForm({
  defaultValues,
  onSubmit,
  submitLabel = "Próximo",
  submitting = false,
}: ConsumptionRoofFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [monthlyConsumption, setMonthlyConsumption] = useState<string>(
    defaultValues?.monthlyConsumption?.toString() ?? "",
  );
  const [connectionType, setConnectionType] = useState<ConnectionType>(
    defaultValues?.connectionType ?? "monofasico",
  );
  const [subgroup, setSubgroup] = useState<"B1" | "B3">(defaultValues?.subgroup ?? "B1");
  const [azimuth, setAzimuth] = useState<string>(
    defaultValues?.roof?.azimuth?.toString() ?? "0",
  );
  const [tilt, setTilt] = useState<string>(
    defaultValues?.roof?.tilt?.toString() ?? "25",
  );
  const [availableArea, setAvailableArea] = useState<string>(
    defaultValues?.roof?.availableArea?.toString() ?? "",
  );
  const [monthlyValues, setMonthlyValues] = useState<(string | undefined)[]>(
    defaultValues?.monthlyConsumptionValues?.map((v) => v.toString()) ??
      Array(12).fill(""),
  );

  const hasSingleValue = monthlyConsumption.trim() !== "";
  const hasArrayValue = monthlyValues.some(
    (v) => v !== "" && v !== undefined,
  );

  const handleSubmit = useCallback(() => {
    setSubmitError(null);

    if (!hasSingleValue && !hasArrayValue) {
      setSubmitError(
        "Informe o consumo médio mensal ou os 12 consumos mensais.",
      );
      return;
    }
    if (hasSingleValue && hasArrayValue) {
      setSubmitError(
        "Informe apenas o consumo médio ou os 12 consumos mensais, não ambos.",
      );
      return;
    }

    const parsedConsumption = hasSingleValue
      ? Number(monthlyConsumption)
      : undefined;
    const parsedValues = hasArrayValue
      ? monthlyValues.map((v) => Number(v ?? 0))
      : undefined;

    if (parsedConsumption !== undefined && (isNaN(parsedConsumption) || parsedConsumption < 0)) {
      setSubmitError("O consumo médio não pode ser negativo.");
      return;
    }
    if (
      parsedValues !== undefined &&
      parsedValues.some((v) => isNaN(v) || v < 0)
    ) {
      setSubmitError("O consumo mensal não pode ser negativo.");
      return;
    }

    if (hasArrayValue && monthlyValues.some((v) => !v || v.trim() === "")) {
      setSubmitError("Preencha os 12 meses.");
      return;
    }

    const input: ConsumptionRoofInput = {
      monthlyConsumption: parsedConsumption,
      monthlyConsumptionValues: parsedValues,
      connectionType,
      subgroup,
      roof: {
        azimuth: Number(azimuth) || 0,
        tilt: Number(tilt) || 0,
        availableArea: availableArea.trim() !== "" ? Number(availableArea) : undefined,
      },
    };

    onSubmit?.(input);
  }, [
    monthlyConsumption,
    monthlyValues,
    connectionType,
    subgroup,
    azimuth,
    tilt,
    availableArea,
    hasSingleValue,
    hasArrayValue,
    onSubmit,
  ]);

  const errors: Record<string, string> = {};
  if (submitError) {
    errors["_submit"] = submitError;
  }

  const isFormValid = hasSingleValue || hasArrayValue;

  return (
    <section className="mt-4 space-y-4" aria-label="Consumo e telhado">
      <form onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}>
        <fieldset className="border rounded-lg p-4 bg-slate-50">
          <legend className="px-2 text-sm font-bold">3. Consumo e telhado</legend>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <div className="space-y-2">
              <label htmlFor="monthlyConsumption" className="text-sm font-medium">
                Consumo médio mensal (kWh)
              </label>
              <input
                id="monthlyConsumption"
                type="number"
                step="any"
                min="0"
                value={monthlyConsumption}
                onChange={(e) => {
                  setMonthlyConsumption(e.target.value);
                  if (e.target.value.trim() !== "") {
                    setMonthlyValues(Array(12).fill(""));
                  }
                }}
                placeholder="Média kWh/mês"
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500">
                Valor em kWh indicado na fatura.
              </p>
              {errors["monthlyConsumption"] && (
                <p className="text-xs text-red-600" role="alert">
                  {errors["monthlyConsumption"]}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <label
                htmlFor="monthlyConsumptionValues"
                className="text-sm font-medium"
              >
                Ou 12 consumos mensais (kWh)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 12 }).map((_, i) => {
                  const month = [
                    "Jan",
                    "Fev",
                    "Mar",
                    "Abr",
                    "Mai",
                    "Jun",
                    "Jul",
                    "Ago",
                    "Set",
                    "Out",
                    "Nov",
                    "Dez",
                  ][i];
                  return (
                    <input
                      key={month}
                      id={`month-${i}`}
                      type="number"
                      step="any"
                      min="0"
                      value={monthlyValues[i] ?? ""}
                      onChange={(e) => {
                        const next = [...monthlyValues];
                        next[i] = e.target.value;
                        setMonthlyValues(next);
                        if (e.target.value.trim() !== "") {
                          setMonthlyConsumption("");
                        }
                      }}
                      placeholder={month}
                      className="w-full border rounded-md px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  );
                })}
              </div>
              {errors["monthlyConsumptionValues"] && (
                <p className="text-xs text-red-600" role="alert">
                  {errors["monthlyConsumptionValues"]}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-3">
            <div className="space-y-2">
              <label htmlFor="subgroup" className="text-sm font-medium">
                Tipo de unidade
              </label>
              <select
                id="subgroup"
                value={subgroup}
                onChange={(e) => setSubgroup(e.target.value as "B1" | "B3")}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="B1">Residência (B1)</option>
                <option value="B3">Pequeno comércio (B3)</option>
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="connectionType" className="text-sm font-medium">
                Tipo de ligação
              </label>
              <select
                id="connectionType"
                value={connectionType}
                onChange={(e) => setConnectionType(e.target.value as ConnectionType)}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="monofasico">Monofásico (30 kWh/mês)</option>
                <option value="bifasico">Bifásico (50 kWh/mês)</option>
                <option value="trifasico">Trifásico (100 kWh/mês)</option>
              </select>
              <p className="text-xs text-slate-500">
                Disponibilidade mínima de faturamento (REN 1000 Art. 291).
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="azimuth" className="text-sm font-medium">
                Azimute do telhado (graus)
              </label>
              <input
                id="azimuth"
                type="number"
                step="any"
                min="0"
                max="360"
                value={azimuth}
                onChange={(e) => setAzimuth(e.target.value)}
                placeholder="0"
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500">
                0 = Norte, 90 = Leste, 180 = Sul, 270 = Oeste.
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="tilt" className="text-sm font-medium">
                Inclinação do telhado (graus)
              </label>
              <input
                id="tilt"
                type="number"
                step="any"
                min="0"
                max="90"
                value={tilt}
                onChange={(e) => setTilt(e.target.value)}
                placeholder="25"
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500">
                0 = horizontal, 90 = vertical.
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <label htmlFor="availableArea" className="text-sm font-medium">
              Área útil disponível (m², opcional)
            </label>
            <input
              id="availableArea"
              type="number"
              step="any"
              min="0"
              value={availableArea}
              onChange={(e) => setAvailableArea(e.target.value)}
              placeholder="50"
              className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {errors["_submit"] && (
            <p className="text-sm text-red-600" role="alert">
              {errors["_submit"]}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={!isFormValid || submitting}
              className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {submitting ? "Enviando..." : submitLabel}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
