/**
 * Tipos dos dados usados na renderização da proposta em PDF.
 * Todos os valores monetários são reais (R$), energia em kWh, potência em kWp
 * e irradiação em kWh/m²/dia.
 */

export interface SimulationCalcData {
  installedKwp: number;
  modules: number;
  annualGeneration: number;
  annualTargetConsumption: number;
  requiredArea: number;
  firstYearSavings: number;
  totalInvestment: number;
  npv: number;
  irr: number | null;
  simplePaybackYear: number | null;
  annualAvoidedEmissions: number;
  irradianceSource: string;
  irradianceVersion: string;
  emissionSource: string;
  tariffSource: string;
  monthlyGeneration: ReadonlyArray<number>;
}

export interface ProposalPDFData {
  proposalId: string;
  proposalStatus: string;
  downloadValidUntil: string;
  lead: {
    name: string;
    email: string;
    phone: string;
    consentVersion: string;
  };
  simulation?: {
    cep: string | null;
    connectionType: string | null;
    monthlyConsumption: number;
    roofAzimuth: number | null;
    roofTilt: number | null;
    roofAvailableArea: number | null;
  };
  calculation: SimulationCalcData;
  assumptions: {
    version: string;
    costPerWp: number;
    upfrontExtras: number;
    tariffAdjustmentRate: number;
    omCostPercentage: number;
    degradationRate: number;
    discountRate: number;
    analysisYears: number;
    selfConsumptionRatio: number;
    fioBShareFrom2029: number;
    emissionFactor: number;
  };
  generatedAt: string;
}
