/**
 * Gráfico mensal de geração vs consumo.
 * Exibe barras lado a lado para geração estimada (kWh) e consumo (kWh)
 * de cada mês do ano.
 */

"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

const MONTHS = [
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
];

interface MonthlyChartProps {
  /** Geração mensal estimada em kWh (12 valores). */
  monthlyGeneration: ReadonlyArray<string>;
  /** Consumo mensal em kWh (12 valores, opcional). */
  monthlyConsumption?: ReadonlyArray<number>;
  /** Altura do gráfico. */
  height?: number;
}

export function MonthlyChart({
  monthlyGeneration,
  monthlyConsumption,
  height = 280,
}: MonthlyChartProps) {
  const data = monthlyGeneration.map((g, i) => ({
    month: MONTHS[i],
    generation: Number(g),
    consumption:
      monthlyConsumption && monthlyConsumption[i] !== undefined
        ? monthlyConsumption[i]
        : 0,
  }));

  const hasConsumption = monthlyConsumption?.some((v) => v !== undefined) ?? false;

  return (
    <section className="mt-4">
      <h2 className="text-sm font-bold mb-2">Geração mensal estimada (kWh)</h2>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" />
          <YAxis label={{ value: "kWh", angle: -90, position: "insideLeft" }} />
          <Tooltip />
          <Legend />
          <Bar
            name="Geração"
            dataKey="generation"
            fill="#16a34a"
            radius={[4, 4, 0, 0]}
          />
          {hasConsumption && (
            <Bar
              name="Consumo"
              dataKey="consumption"
              fill="#2563eb"
              radius={[4, 4, 0, 0]}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
      {!hasConsumption && (
        <p className="text-xs text-slate-500 mt-1">
          Consumo não informado: apenas a geração estimada é exibida.
        </p>
      )}
    </section>
  );
}
