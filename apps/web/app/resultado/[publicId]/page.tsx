/**
 * Página de resultados da simulação.
 * Reabre o resultado público congelado por UUID opaco e exibe geração,
 * potência, economia e investimento, com gráfico mensal, tabela e fontes.
 * É renderizada no servidor; só o recálculo e o editor rodam no navegador.
 * Não expõe endereço preciso, contato, coordenadas privadas nem dados
 * administrativos.
 */

import Link from "next/link";
import { brl, num } from "../../../lib/format";
import { getSimulation, type SimulationDto } from "../../../lib/api";
import { MonthlyChart } from "../../../components/monthly-chart";
import { AreaShortfallNotice, AssumptionsSection } from "../../../components/result-recalculation";

interface ResultPageProps {
  params: Promise<{ publicId: string }>;
}

export default async function ResultPage({ params }: ResultPageProps) {
  const { publicId } = await params;
  let result: SimulationDto;
  try {
    result = await getSimulation(publicId);
  } catch (err) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <h1 className="text-2xl font-bold">Resultado da simulação</h1>
        <p className="text-sm text-red-700" role="alert">
          {err instanceof Error ? err.message : "Falha ao carregar a simulação."}
        </p>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Resultado da simulação</h1>

      {/* Destaques principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-xs text-slate-500">Geração anual</p>
          <p className="text-lg font-mono font-bold">
            {num(result.annualGeneration)} kWh
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-xs text-slate-500">Potência instalada</p>
          <p className="text-lg font-mono font-bold">
            {num(result.installedKwp)} kWp
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-xs text-slate-500">Economia ano 1</p>
          <p className="text-lg font-mono font-bold">
            {brl(result.firstYearSavings)}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-xs text-slate-500">Investimento</p>
          <p className="text-lg font-mono font-bold">
            {brl(result.totalInvestment)}
          </p>
        </div>
      </div>

      {Number(result.annualTargetConsumption) === 0 && (
        <p className="text-sm text-amber-600 bg-amber-50 p-3 rounded-md border border-amber-200 mb-4" role="alert">
          Dados incompletos: nenhum consumo foi informado. A geração é exibida
          como estimativa isolada; o dimensionamento econômico requer consumo.
        </p>
      )}
      {/* Gráfico mensal */}
      <MonthlyChart
        monthlyGeneration={result.monthlyGeneration}
        monthlyConsumption={result.monthlyConsumption}
      />

      {/* Tabela de resultados */}
      <section className="mt-4">
        <h2 className="text-sm font-bold mb-2">Resumo do dimensionamento</h2>
        <table className="w-full text-left border-collapse border border-slate-200">
          <thead>
            <tr className="bg-slate-50">
              <th className="border border-slate-200 px-3 py-2 text-xs">
                Item
              </th>
              <th className="border border-slate-200 px-3 py-2 text-xs">
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Módulos
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {result.modules}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Potência alvo
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.targetKwp)} kWp
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Área necessária
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.requiredArea)} m²
              </td>
            </tr>
            {result.availableArea && (
              <tr>
                <td className="border border-slate-200 px-3 py-2 text-sm">
                  Área disponível
                </td>
                <td className="border border-slate-200 px-3 py-2 text-sm">
                  {num(result.availableArea)} m²
                </td>
              </tr>
            )}
            {result.areaShortfall && (
              <tr className="bg-red-50">
                <td className="border border-red-200 px-3 py-2 text-sm text-red-700">
                  Falta de área
                </td>
                <td className="border border-red-200 px-3 py-2 text-sm text-red-700">
                  {num(result.areaShortfall)} m²
                </td>
              </tr>
            )}
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Rendimento específico anual
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.annualSpecificYield)} kWh/kWp/ano
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Consumo anual alvo
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.annualTargetConsumption)} kWh/ano
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Cabe na área disponível
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {result.fits ? "Sim" : "Não"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Payback simples
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {result.simplePaybackYear !== null
                  ? `${result.simplePaybackYear} anos`
                  : "Não atingido em 25 anos"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Payback descontado
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {result.discountedPaybackYear !== null
                  ? `${result.discountedPaybackYear} anos`
                  : "Não atingido em 25 anos"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Emissões evitadas acumuladas
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.cumulativeAvoidedEmissions)} tCO₂
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                VPL
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {brl(result.npv)}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                TIR
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {result.irr !== null ? `${num(result.irr * 100)}%` : "—"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                Emissões evitadas (ano 1)
              </td>
              <td className="border border-slate-200 px-3 py-2 text-sm">
                {num(result.annualAvoidedEmissions)} tCO₂
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <details className="mt-4">
        <summary className="text-sm font-bold cursor-pointer">Fluxo de caixa anual</summary>
        <table className="w-full text-left border-collapse border border-slate-200 text-sm mt-2">
          <thead>
            <tr className="bg-slate-50">
              <th className="border border-slate-200 px-3 py-1">Ano</th>
              <th className="border border-slate-200 px-3 py-1">Fluxo (R$)</th>
              <th className="border border-slate-200 px-3 py-1">Acumulado (R$)</th>
            </tr>
          </thead>
          <tbody>
            {result.cashFlows.map((flow) => (
              <tr key={flow.year}>
                <td className="border border-slate-200 px-3 py-1">{flow.year}</td>
                <td className="border border-slate-200 px-3 py-1">{num(flow.netCashFlow)}</td>
                <td className="border border-slate-200 px-3 py-1">{num(flow.cumulativeCashFlow)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      {/* Fontes */}
      <section className="mt-4">
        <h2 className="text-sm font-bold mb-2">Fontes e limitações</h2>
        <ul className="list-disc list-inside text-sm text-slate-600 space-y-1">
          <li>
            Irradiação: {result.irradianceSource} (v{result.irradianceVersion})
          </li>
          {result.irradianceDistanceKm > 0 && (
            <li>
              Ponto mais próximo a {num(result.irradianceDistanceKm, 1)} km
            </li>
          )}
          <li>Tarifa: {result.tariffSource}.</li>
          <li>
            Fator de emissão: {result.emissionSource}. Não representa créditos de carbono.
          </li>
          <li>
            Fio B: transição da Lei 14.300 até 2028. De 2029 em diante a regra ainda
            não está definida; este cenário considera{" "}
            {Math.round((result.assumptions?.fioBShareFrom2029 ?? 1) * 100)}%.
          </li>
          <li>
            Fio B a partir de 2029 é um cenário (100%), ainda não confirmado.
          </li>
          <li>
            Estimativa educacional: não promete economia, retorno garantido ou
            precisão de fatura.
          </li>
          <li>
            Versão de cálculo: {result.calculationVersion}.
          </li>
        </ul>
      </section>

      {!result.fits && <AreaShortfallNotice publicId={result.publicId} />}
      {result.fits && Number(result.installedKwp) < Number(result.targetKwp) && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          Cenário limitado pela área: cobre menos que a potência alvo de {num(result.targetKwp, 3)} kWp.
        </p>
      )}

      <Link
        href={`/solicitar-proposta?simulacao=${encodeURIComponent(result.publicId)}`}
        className="inline-block px-4 py-2 text-sm rounded-md bg-green-700 text-white hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-500"
      >
        Solicitar proposta desta simulação
      </Link>

      <p className="text-sm">
        <Link
          href={`/comparar?id=${encodeURIComponent(result.publicId)}`}
          className="text-blue-700 underline"
        >
          Abrir no comparador
        </Link>
      </p>

      <AssumptionsSection publicId={result.publicId} assumptions={result.assumptions} />
    </main>
  );
}
