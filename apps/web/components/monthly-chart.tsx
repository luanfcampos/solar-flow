/**
 * Geração contra consumo, mês a mês, em SVG simples. As séries se distinguem
 * por cor e por textura; a tabela abaixo do gráfico traz os mesmos números.
 */

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const WIDTH = 640;
const HEIGHT = 280;
const LEFT = 48;
const BOTTOM = 24;
const TOP = 8;
const CELL = "border border-slate-200 px-3 py-1";

interface MonthlyChartProps {
  /** Geração mensal estimada em kWh (12 valores). */
  monthlyGeneration: ReadonlyArray<string>;
  /** Consumo mensal em kWh (12 valores, opcional). */
  monthlyConsumption?: ReadonlyArray<number>;
}

const format = (value: number): string =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: 0 });

export function MonthlyChart({ monthlyGeneration, monthlyConsumption }: MonthlyChartProps) {
  const generation = monthlyGeneration.map(Number);
  const consumption = monthlyConsumption?.length ? monthlyConsumption : null;
  const max = Math.max(1, ...generation, ...(consumption ?? []));
  const plot = HEIGHT - TOP - BOTTOM;
  const slot = (WIDTH - LEFT) / 12;
  const bar = slot * (consumption ? 0.38 : 0.6);
  const y = (value: number) => TOP + plot * (1 - value / max);

  return (
    <section className="mt-4">
      <h2 className="mb-2 text-sm font-bold">Geração mensal estimada (kWh)</h2>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img"
        aria-label={`Gráfico de barras mensal de geração${consumption ? " e consumo" : ""} em kWh`}>
        <defs>
          <pattern id="consumo" width="6" height="6" patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#2563eb" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" strokeWidth="2" />
          </pattern>
        </defs>
        {[0, 0.5, 1].map((step) => (
          <g key={step}>
            <line x1={LEFT} x2={WIDTH} y1={y(max * step)} y2={y(max * step)} stroke="#cbd5e1" />
            <text x={LEFT - 6} y={y(max * step) + 4} textAnchor="end" fontSize="12" fill="#334155">
              {format(max * step)}
            </text>
          </g>
        ))}
        {MONTHS.map((month, i) => {
          const start = LEFT + i * slot + (slot - bar * (consumption ? 2 : 1)) / 2;
          const series = [
            { name: "Geração", value: generation[i] ?? 0, fill: "#15803d" },
            ...(consumption ? [{ name: "Consumo", value: consumption[i] ?? 0, fill: "url(#consumo)" }] : []),
          ];
          return (
            <g key={month}>
              {series.map((item, n) => (
                <rect key={item.name} x={start + n * bar} width={bar} y={y(item.value)}
                  height={TOP + plot - y(item.value)} fill={item.fill}>
                  <title>{`${item.name} em ${month}: ${format(item.value)} kWh`}</title>
                </rect>
              ))}
              <text x={LEFT + i * slot + slot / 2} y={HEIGHT - 6} textAnchor="middle"
                fontSize="12" fill="#334155">
                {month}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-xs text-slate-700">
        {consumption
          ? "Verde liso: geração. Azul listrado: consumo."
          : "Consumo não informado: apenas a geração estimada é exibida."}
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-bold">Tabela mensal</summary>
        <table className="mt-2 w-full border-collapse border border-slate-200 text-left text-sm">
          <caption className="sr-only">
            {`Geração${consumption ? " e consumo" : ""} por mês, em kWh`}
          </caption>
          <thead>
            <tr className="bg-slate-50">
              <th scope="col" className={CELL}>Mês</th>
              <th scope="col" className={CELL}>Geração (kWh)</th>
              {consumption && <th scope="col" className={CELL}>Consumo (kWh)</th>}
            </tr>
          </thead>
          <tbody>
            {MONTHS.map((month, i) => (
              <tr key={month}>
                <th scope="row" className={`${CELL} font-normal`}>{month}</th>
                <td className={CELL}>{format(generation[i] ?? 0)}</td>
                {consumption && <td className={CELL}>{format(consumption[i] ?? 0)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
