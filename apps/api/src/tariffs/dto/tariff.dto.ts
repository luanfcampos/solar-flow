/**
 * DTOs for tariff queries and responses.
 * Resolves tariff validity and subgroup without ambiguity.
 */

import {
  IsOptional,
  IsString,
  IsDateString,
  IsIn,
} from "class-validator";

/** Query parameters for resolving the current tariff of a distributor. */
export class TariffCurrentQueryDto {
  /** Distributor ID (UUID) */
  @IsString()
  distributorId!: string;

  /** Subgroup (e.g. "B1", "B2"). Optional - resolves unambiguously when provided */
  @IsOptional()
  @IsString()
  @IsIn(["B1", "B2", "B3", "B4", "residencial", "comercial"], {
    message: "Invalid subgroup",
  })
  subgroup?: string;

  /** Tariff modality. Optional */
  @IsOptional()
  @IsString()
  modality?: string;

  /** Reference date for validity resolution (ISO 8601). Defaults to now. */
  @IsOptional()
  @IsDateString()
  effectiveDate?: string;
}

/** Public tariff components representation. */
export class TariffComponentsDto {
  /** Tarifa de Energia (TE) in R$/kWh */
  te!: string;
  /** Tarifa de Uso do Sistema de Distribuição (TUSD) in R$/kWh */
  tusd!: string;
  /** Fio B component in R$/kWh (separate from TUSD) */
  fioB!: string;
  /** Subgroup */
  subgroup!: string;
  /** Modality */
  modality!: string;
  /** Validity start */
  effectiveFrom!: string;
  /** Validity end (null if currently in force) */
  effectiveTo!: string | null;
  /** Distributor ID */
  distributorId!: string;
}
