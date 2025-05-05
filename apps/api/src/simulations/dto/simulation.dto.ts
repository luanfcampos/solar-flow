/**
 * DTOs for simulation requests and responses.
 * Public simulation exposes only safe fields: no precise address, contact,
 * private coordinates, proposal or administrative data.
 */

import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateNested,
} from "class-validator";

/** Connection type for group B consumers (REN 1000 Art. 291). */
export type ConnectionType = "monofasico" | "bifasico" | "trifasico";

/** Roof geometry input for a simulation. */
export class RoofGeometryDto {
  /** Azimuth orientation in degrees (0 = North, 90 = East, 180 = South, 270 = West) */
  @IsNumber()
  @Min(0)
  azimuth!: number;

  /** Tilt angle in degrees from horizontal (0 = flat, 90 = vertical) */
  @IsNumber()
  @Min(0)
  @Max(90)
  tilt!: number;

  /** Available roof area in square meters (optional) */
  @IsOptional()
  @IsPositive()
  availableArea?: number;
}

/** Module specification input for a simulation. */
export class ModuleSpecDto {
  /** Peak power in watts-peak (Wp) */
  @IsInt()
  @IsPositive()
  wp!: number;

  /** Module area in square meters */
  @IsPositive()
  area!: number;
}

/** Premissas que o usuário pode alterar; o restante vem da versão ativa. */
export class AssumptionOverridesDto {
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(20)
  costPerWp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000000)
  upfrontExtras?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(0.3)
  tariffAdjustmentRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(0.05)
  degradationRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(0.5)
  discountRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(0.1)
  omCostPercentage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  selfConsumptionRatio?: number;

  /** Scenario for the Fio B share from 2029 on, not yet defined by regulation */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  fioBShareFrom2029?: number;
}

/** Input parameters for creating a simulation. */
export class CreateSimulationDto {
  /** Premissas alteradas pelo usuário para este cenário */
  @IsOptional()
  @ValidateNested()
  @Type(() => AssumptionOverridesDto)
  assumptions?: AssumptionOverridesDto;

  /** Postal code (CEP) for address lookup (optional) */
  @IsOptional()
  @IsString()
  cep?: string;

  /** Latitude of the site */
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  /** Longitude of the site */
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  /** Distributor UUID (optional, resolved from CEP if not provided) */
  @IsOptional()
  @IsString()
  distributorId?: string;

  /** Connection type: monofasico, bifasico or trifasico */
  @IsIn(["monofasico", "bifasico", "trifasico"])
  connectionType!: ConnectionType;

  /** Install only the modules that fit the available roof area */
  @IsOptional()
  @IsBoolean()
  limitToArea?: boolean;

  /** Tariff subgroup: B1 residential (default) or B3 small business */
  @IsOptional()
  @IsIn(["B1", "B3"])
  subgroup?: "B1" | "B3";

  /** Average monthly consumption in kWh, or array of 12 monthly values */
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyConsumption?: number;

  /** Twelve monthly consumption values in kWh (alternative to single value) */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(12)
  @ArrayMaxSize(12)
  @IsNumber({}, { each: true })
  @Min(0, { each: true })
  monthlyConsumptionValues?: ReadonlyArray<number>;

  /** Roof geometry */
  @ValidateNested()
  @Type(() => RoofGeometryDto)
  roof!: RoofGeometryDto;

  /** Module specification (optional, defaults to 500 Wp module) */
  @IsOptional()
  @ValidateNested()
  @Type(() => ModuleSpecDto)
  module?: ModuleSpecDto;
}

/** Public simulation result representation. */
export class SimulationDto {
  /** Public opaque UUID */
  publicId!: string;
  /** Calculation version (immutable assumptions snapshot) */
  calculationVersion!: string;
  /** Target power in kWp (before module rounding) */
  targetKwp!: string;
  /** Installed power in kWp (after module rounding) */
  installedKwp!: string;
  /** Number of modules */
  modules!: number;
  /** Required area in m² */
  requiredArea!: string;
  /** Available area in m² (if provided) */
  availableArea?: string;
  /** Whether the system fits in the available area */
  fits!: boolean;
  /** Area shortfall in m² (if not fits) */
  areaShortfall?: string;
  /** Annual specific yield (kWh/kWp/year) */
  annualSpecificYield!: string;
  /** Monthly generation estimates (kWh) */
  monthlyGeneration!: ReadonlyArray<string>;
  /** Annual generation (kWh) */
  annualGeneration!: string;
  /** Annual target consumption used for sizing (kWh/year) */
  annualTargetConsumption!: string;
  /** Total upfront investment (R$) */
  totalInvestment!: string;
  /** Simple payback year, or null if not reached */
  simplePaybackYear: number | null = null;
  /** Net Present Value (R$) */
  npv!: string;
  /** Internal Rate of Return (decimal, e.g. 0.1307), or null */
  irr: number | null = null;
  /** First-year savings (R$) */
  firstYearSavings!: string;
  /** Annual avoided emissions (tCO₂) */
  annualAvoidedEmissions!: string;
  /** Monthly consumption used in the calculation (kWh) */
  monthlyConsumption!: ReadonlyArray<number>;
  /** Discounted payback year, or null if not reached */
  discountedPaybackYear: number | null = null;
  /** Yearly cash flow (R$); year 0 is the investment */
  cashFlows!: ReadonlyArray<{ year: number; netCashFlow: string; cumulativeCashFlow: string }>;
  /** Avoided emissions over the analysis period (tCO₂) */
  cumulativeAvoidedEmissions!: string;
  /** Assumptions frozen with this simulation */
  assumptions?: Required<AssumptionOverridesDto>;
  /** Where the grid emission factor came from */
  emissionSource!: string;
  /** Tariff used; fictitious values are labelled "Demonstração" */
  tariffSource!: string;
  /** Source of irradiance data */
  irradianceSource!: string;
  /** Version of irradiance data */
  irradianceVersion!: string;
  /** Distance to irradiance point (km) */
  irradianceDistanceKm!: number;
}
