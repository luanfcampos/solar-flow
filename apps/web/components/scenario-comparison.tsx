/**
 * Comparador de até três cenários fotovoltaicos lado a lado.
 * Em desktop exibe os cenários em colunas; em mobile empilha verticalmente.
 * Diferenças entre os valores de cada cenário e o primeiro (base) são
 * destacadas. Sem dados de contato ou endereço preciso.
 */

"use client";

import { brl, num } from "../lib/format";
import type { SimulationDto } from "../lib/api";

interface ScenarioCardProps {
  scenario: SimulationDto;
  index: number;
  /** Cenário de referência; ausente no próprio cenário base. */
  base?: SimulationDto;
}

/** Diferença em relação ao cenário base, em texto (não depende de cor). */
function Delta({ value, base }: { value: string; base?: string }) {
  if (base === undefined) return null;
  const diff = Number(value) - Number(base);
  if (!diff) return <span className="block text-xs text-slate-500">igual à base</span>;
  return (
    <span className="block text-xs font-bold text-amber-800">
      {diff > 0 ? "+" : ""}
      {diff.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} vs. base
    </span>
  );
}

function ScenarioCard({ scenario, index, base }: ScenarioCardProps) {
  const isBase = base === undefined;
  return (
    <section
      className="border rounded-lg p-4 bg-white shadow-sm"
      aria-labelledby={`scenario-${index}-title`}
    >
      <h3 id={`scenario-${index}-title`} className="text-sm font-bold mb-3">
        Cenário {index + 1}{isBase ? " (base)" : ""}
      </h3>
      <table className="w-full text-left border-collapse text-sm">
        <tbody className="divide-y divide-slate-200">
          <tr>
            <td className="px-2 py-1 text-slate-500 w-1/3">Geração anual</td>
            <td className="px-2 py-1 font-mono font-bold">
              {num(scenario.annualGeneration)} kWh
              <Delta value={scenario.annualGeneration} base={base?.annualGeneration} />
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Potência instalada</td>
            <td className="px-2 py-1 font-mono font-bold">
              {num(scenario.installedKwp)} kWp
              <Delta value={scenario.installedKwp} base={base?.installedKwp} />
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Módulos</td>
            <td className="px-2 py-1 font-mono font-bold">
              {scenario.modules}
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Área necessária</td>
            <td className="px-2 py-1 font-mono font-bold">
              {num(scenario.requiredArea)} m²
              <Delta value={scenario.requiredArea} base={base?.requiredArea} />
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Investimento</td>
            <td className="px-2 py-1 font-mono font-bold">
              {brl(scenario.totalInvestment)}
              <Delta value={scenario.totalInvestment} base={base?.totalInvestment} />
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Economia ano 1</td>
            <td className="px-2 py-1 font-mono font-bold">
              {brl(scenario.firstYearSavings)}
              <Delta value={scenario.firstYearSavings} base={base?.firstYearSavings} />
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Payback simples</td>
            <td className="px-2 py-1 font-mono font-bold">
              {scenario.simplePaybackYear !== null
                ? `${scenario.simplePaybackYear} anos`
                : "Não atingido"}
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">VPL</td>
            <td className="px-2 py-1 font-mono font-bold">
              {brl(scenario.npv)}
              <Delta value={scenario.npv} base={base?.npv} />
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

interface ScenarioComparisonProps {
  /** Até três simulações para comparar. */
  scenarios: ReadonlyArray<SimulationDto>;
}

export function ScenarioComparison({
  scenarios,
}: ScenarioComparisonProps) {
  const visible = scenarios.slice(0, 3);

  return (
    <section className="mt-6" aria-label="Comparação de cenários">
      <h2 className="text-sm font-bold mb-3">Comparar até três cenários</h2>
      <p className="text-xs text-slate-500 mb-4">
        Diferenças em relação ao cenário base são destacadas.
      </p>
      <div
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {visible.map((scenario, i) => (
          <ScenarioCard
            key={scenario.publicId}
            scenario={scenario}
            index={i}
            base={i === 0 ? undefined : visible[0]}
          />
        ))}
      </div>
      {visible.length > 1 && (
        <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200">
          <p className="text-xs text-amber-700 font-medium mb-1">
            Observação:
          </p>
          <p className="text-xs text-amber-700">
            Os valores são estimativas educacionais e não garantem retorno ou
            precisão de fatura.
          </p>
        </div>
      )}
    </section>
  );
}
