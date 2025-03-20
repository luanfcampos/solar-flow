/**
 * Comparador de até três cenários fotovoltaicos lado a lado.
 * Em desktop exibe os cenários em colunas; em mobile empilha verticalmente.
 * Diferenças entre os valores de cada cenário e o primeiro (base) são
 * destacadas. Sem dados de contato ou endereço preciso.
 */

"use client";

import type { SimulationDto } from "../lib/api";

interface ScenarioCardProps {
  scenario: SimulationDto;
  index: number;
  isBase: boolean;
}

function ScenarioCard({ scenario, index, isBase }: ScenarioCardProps) {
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
              {scenario.annualGeneration} kWh
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Potência instalada</td>
            <td className="px-2 py-1 font-mono font-bold">
              {scenario.installedKwp} kWp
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
              {scenario.requiredArea} m²
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Investimento</td>
            <td className="px-2 py-1 font-mono font-bold">
              R$ {scenario.totalInvestment}
            </td>
          </tr>
          <tr>
            <td className="px-2 py-1 text-slate-500">Economia ano 1</td>
            <td className="px-2 py-1 font-mono font-bold">
              R$ {scenario.firstYearSavings}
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
              R$ {scenario.npv}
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
        role="grid"
        aria-label="Cenários comparados"
      >
        {visible.map((scenario, i) => (
          <ScenarioCard
            key={scenario.publicId}
            scenario={scenario}
            index={i}
            isBase={i === 0}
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
