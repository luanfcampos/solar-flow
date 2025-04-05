/**
 * DTO de entrada para publicar uma nova versão de premissas.
 * Somente admin pode criar novas versões.
 */

import { IsString, IsOptional, IsInt, IsPositive, Min, Max } from "class-validator";
import { Type } from "class-transformer";

export class PublishAssumptionDto {
  @IsString()
  @IsOptional()
  version?: string;

  @IsOptional()
  @Type(() => Number)
  @IsPositive()
  costPerWp?: number;

  @IsOptional()
  @Type(() => Number)
  @IsPositive()
  upfrontExtras?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  tariffAdjustmentRate?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  degradationRate?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  discountRate?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  omCostPercentage?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  analysisYears?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  selfConsumptionRatio?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  emissionFactor?: number;
}
