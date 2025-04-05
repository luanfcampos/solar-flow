/**
 * DTO de saída de uma versão de premissas.
 */

export class AssumptionDto {
  id!: string;
  version!: string;
  active!: boolean;
  costPerWp!: number;
  upfrontExtras!: number;
  tariffAdjustmentRate!: number;
  degradationRate!: number;
  discountRate!: number;
  omCostPercentage!: number;
  analysisYears!: number;
  selfConsumptionRatio!: number;
  emissionFactor!: number;
  createdAt!: Date;
}

export class AssumptionsPageDto {
  items!: AssumptionDto[];
  total!: number;
}
