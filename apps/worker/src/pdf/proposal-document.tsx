/**
 * Renderização da proposta em PDF com @react-pdf/renderer.
 * Documento em português (pt-BR) com moeda, datas e unidades locais.
 */

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { ProposalPDFData } from "./types.js";

const money = (value: number): string =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const percent = (value: number): string =>
  new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);

const number2 = (value: number): string =>
  new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#1a1a1a",
  },
  company: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#14532d",
    marginBottom: 2,
  },
  companySub: {
    fontSize: 8.5,
    color: "#6b7280",
    marginBottom: 14,
  },
  title: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#111827",
    marginTop: 8,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#14532d",
    marginTop: 12,
    marginBottom: 4,
  },
  text: {
    marginBottom: 4,
    lineHeight: 1.35,
  },
  bold: {
    fontWeight: "bold",
  },
  small: {
    fontSize: 8,
    color: "#6b7280",
    lineHeight: 1.3,
  },
  table: {
    width: "100%",
    marginTop: 4,
    marginBottom: 8,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e7eb",
    paddingTop: 3,
    paddingBottom: 3,
  },
  tableCell: {
    flex: 1,
    paddingRight: 8,
  },
  tableCellRight: {
    flex: 1,
    paddingRight: 8,
    textAlign: "right",
  },
  tableHeader: {
    fontWeight: "bold",
    fontSize: 8.5,
    color: "#374151",
    borderBottomWidth: 1,
    borderBottomColor: "#14532d",
    paddingBottom: 4,
  },
  disclaimer: {
    fontSize: 7.5,
    color: "#6b7280",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    paddingTop: 8,
    marginTop: 14,
    lineHeight: 1.3,
  },
});

const MONTHS = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

export function ProposalDocument({
  data,
}: {
  data: ProposalPDFData;
}) {
  const c = data.calculation;
  const monthly = c.monthlyGeneration;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.company}>SolarFlow</Text>
        <Text style={styles.companySub}>
          Simulador fotovoltaico - Proposta de simulação (estimativa educacional)
        </Text>

        <Text style={styles.title}>1. Dados do solicitante</Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Nome:</Text> {data.lead.name}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>E-mail:</Text> {data.lead.email}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Telefone:</Text> {data.lead.phone}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Versão do consentimento (LGPD):</Text>{" "}
          {data.lead.consentVersion}
        </Text>

        <Text style={styles.title}>2. Entradas da simulação</Text>
        {data.simulation && (
          <>
            <Text style={styles.text}>
              <Text style={styles.bold}>CEP:</Text> {data.simulation.cep ?? "Não informado"}
            </Text>
            <Text style={styles.text}>
              <Text style={styles.bold}>Tipo de ligação:</Text>{" "}
              {data.simulation.connectionType ?? "Não informado"}
            </Text>
            <Text style={styles.text}>
              <Text style={styles.bold}>Consumo médio (kWh/mês):</Text>{" "}
              {number2(data.simulation.monthlyConsumption)}
            </Text>
            <Text style={styles.text}>
              <Text style={styles.bold}>Orientação do telhado (graus):</Text>{" "}
              {data.simulation.roofAzimuth != null
                ? number2(data.simulation.roofAzimuth)
                : "Não informado"}
            </Text>
            <Text style={styles.text}>
              <Text style={styles.bold}>Inclinação do telhado (graus):</Text>{" "}
              {data.simulation.roofTilt != null
                ? number2(data.simulation.roofTilt)
                : "Não informado"}
            </Text>
            <Text style={styles.text}>
              <Text style={styles.bold}>Área útil disponível (m²):</Text>{" "}
              {data.simulation.roofAvailableArea != null
                ? number2(data.simulation.roofAvailableArea)
                : "Não informado"}
            </Text>
          </>
        )}

        <Text style={styles.title}>3. Resultado da simulação</Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Potência instalada (kWp):</Text>{" "}
          {number2(c.installedKwp)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Quantidade de módulos:</Text> {c.modules}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Área necessária (m²):</Text>{" "}
          {number2(c.requiredArea)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Geração anual estimada (kWh/ano):</Text>{" "}
          {number2(c.annualGeneration)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Consumo-alvo anual (kWh/ano):</Text>{" "}
          {number2(c.annualTargetConsumption)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Economia estimada no 1º ano (R$/ano):</Text>{" "}
          {money(c.firstYearSavings)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Emissões evitadas (tCO2/ano):</Text>{" "}
          {number2(c.annualAvoidedEmissions)}
        </Text>

        <Text style={styles.title}>Geração mensal estimada (kWh/mês)</Text>
        <View style={styles.table}>
          <View style={[styles.tableRow, styles.tableHeader]}>
            <Text style={styles.tableCell}>Mês</Text>
            <Text style={styles.tableCellRight}>Geração (kWh)</Text>
          </View>
          {MONTHS.map((month, index) => (
            <View key={month} style={styles.tableRow}>
              <Text style={styles.tableCell}>{month}</Text>
              <Text style={styles.tableCellRight}>
                {number2(monthly[index] ?? 0)}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.title}>4. Premissas de cálculo</Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Versão de cálculo:</Text> {data.assumptions.version}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Custo (R$/Wp):</Text>{" "}
          {money(data.assumptions.costPerWp)}
        </Text>
        <Text>
          <Text style={styles.bold}>Extras iniciais:</Text> {money(data.assumptions.upfrontExtras)}
        </Text>
        <Text>
          <Text style={styles.bold}>Reajuste tarifário anual:</Text> {percent(data.assumptions.tariffAdjustmentRate)}
        </Text>
        <Text>
          <Text style={styles.bold}>Operação e manutenção ao ano:</Text> {percent(data.assumptions.omCostPercentage)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Degradação dos módulos (ao ano):</Text>{" "}
          {percent(data.assumptions.degradationRate)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Taxa de desconto (ao ano):</Text>{" "}
          {percent(data.assumptions.discountRate)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Anos de análise:</Text> {data.assumptions.analysisYears}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Autoconsumo simultâneo:</Text>{" "}
          {percent(data.assumptions.selfConsumptionRatio)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Fio B a partir de 2029 (cenário, regra não definida):</Text>{" "}
          {percent(data.assumptions.fioBShareFrom2029)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Fator de emissão (tCO2/MWh):</Text>{" "}
          {data.assumptions.emissionFactor.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}
        </Text>

        <Text style={styles.title}>5. Indicadores financeiros</Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Investimento total (R$):</Text>{" "}
          {money(c.totalInvestment)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>VPL (R$):</Text> {money(c.npv)}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>TIR (ao ano):</Text>{" "}
          {c.irr != null ? percent(c.irr) : "Não atingida ou não definida"}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Payback simples (anos):</Text>{" "}
          {c.simplePaybackYear != null
            ? number2(c.simplePaybackYear)
            : "Não atingido em 25 anos"}
        </Text>

        <Text style={styles.title}>6. Fontes</Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Irradiação solar:</Text> {c.irradianceSource} (v{
          c.irradianceVersion
        })
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Tarifas:</Text> {c.tariffSource}
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Fator de emissão:</Text> MCTI - Sistema Interligado
          Nacional (SIN)
        </Text>

        <Text style={styles.title}>7. Limitações</Text>
        <Text style={styles.small}>
          Esta é uma estimativa educacional. Não promete economia, retorno garantido
          nem precisão de fatura. Os cálculos usam premissas simplificadas (irradiação
          média mensal, taxa de desempenho e perfil de consumo estimado) e não
          substituem uma análise técnica ou uma fatura real. Exclui grupo A,
          financiamento, baterias e integrações com fornecedores de equipamentos.
          Quando os dados de origem são de demonstração ("Demonstração"), não os
          utilize para decisões de compra.
        </Text>

        <Text style={styles.title}>8. Validade</Text>
        <Text style={styles.text}>
          O link de download desta proposta é válido por sete dias a partir da
          emissão, ou seja, até {data.downloadValidUntil}. Após esse prazo o link
          expira e uma nova solicitação deve ser gerada.
        </Text>
        <Text style={styles.text}>
          <Text style={styles.bold}>Data de emissão:</Text> {data.generatedAt}
        </Text>

        <Text style={styles.disclaimer}>
          SolarFlow - estimativa fotovoltaica educacional para consumidores do grupo
          B, conectados à rede, sem bateria. Este documento não é uma proposta
          comercial vinculante nem uma fatura de energia.
        </Text>
      </Page>
    </Document>
  );
}

export async function renderProposalPDF(
  data: ProposalPDFData,
): Promise<Buffer> {
  const buffer = await renderToBuffer(<ProposalDocument data={data} />);
  return Buffer.from(buffer);
}
