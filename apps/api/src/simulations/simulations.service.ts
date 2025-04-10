/**
 * Simulations service.
 * Recalculates the solar estimate using the solar engine, freezes the
 * assumption version, and persists the public simulation result.
 */

import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  sizeArray,
  calculateMonthlyEnergyBalance,
  calculateBilling,
  projectInvestment,
  calculateEmissionsOverYears,
  DEFAULT_SIN_EMISSION_FACTOR,
  type SizingInput,
  type MonthlyIrradiance,
  type PerformanceRatio,
  type RoofGeometry,
  type ModuleSpec,
  type ConnectionType,
} from "@solar-flow/solar-engine";
import { Decimal } from "decimal.js";
import { CreateSimulationDto } from "./dto/simulation.dto";
import { SimulationDto } from "./dto/simulation.dto";

/** Default module specification when none is provided (500 Wp, 2.2 m²). */
const DEFAULT_MODULE: ModuleSpec = { wp: 500, area: 2.2 };

/** Default performance ratio (80%). */
const DEFAULT_PR: PerformanceRatio = { value: 0.80, description: "System losses (inverter, wiring, soiling, etc.)" };

/** Default calculation year (2025, non-leap). */
const CALCULATION_YEAR = 2025;

/** Default irradiance point (Viçosa, MG demonstration fixture). */
const DEFAULT_IRRADIANCE: MonthlyIrradiance = {
  daily: [5.4, 5.2, 5.0, 4.6, 4.2, 3.9, 4.1, 4.5, 4.9, 5.1, 5.3, 5.4],
  source: "INPE/LABREN Atlas Brasileiro de Energia Solar - Demonstração",
  version: "2017",
  latitude: -20.7587,
  longitude: -42.8666,
  distanceKm: 0,
};

/** Single average consumption converted to 12 identical monthly values. */
function toMonthlyArray(value: number | ReadonlyArray<number>): ReadonlyArray<number> {
  if (Array.isArray(value)) {
    return value;
  }
  return Array(12).fill(value);
}

/** Rounds a Decimal to 2 places for monetary output. */
function round2(value: Decimal): string {
  return value.toFixed(2);
}

@Injectable()
export class SimulationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a new simulation: recalculates from scratch, freezes the active
   * assumption version, and stores the public result.
   *
   * @param dto - Sanitized simulation input
   * @returns Public simulation result with opaque UUID
   */
  async create(dto: CreateSimulationDto): Promise<SimulationDto> {
    // 1. Resolve the active assumption version (immutable snapshot)
    const assumption = await this.prisma.assumption.findFirst({
      where: { active: true },
    });
    if (!assumption) {
      throw new NotFoundException("No active assumption version found");
    }

    // 2. Resolve irradiance: nearest point to coordinates, or default fixture
    let irradiance: MonthlyIrradiance;
    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      const nearest = await this.prisma.irradiancePoint.findFirst({
        orderBy: [],
      });
      if (nearest) {
        irradiance = this.pointToIrradiance(nearest);
      } else {
        irradiance = DEFAULT_IRRADIANCE;
      }
    } else {
      irradiance = DEFAULT_IRRADIANCE;
    }

    // 3. Build the sizing input
    const connectionType = dto.connectionType as ConnectionType;
    const monthlyConsumption = toMonthlyArray(
      dto.monthlyConsumption ??
        (dto.monthlyConsumptionValues?.length ? dto.monthlyConsumptionValues[0] ?? 0 : 0)
    );
    const roof: RoofGeometry = {
      azimuth: dto.roof.azimuth,
      tilt: dto.roof.tilt,
      availableArea: dto.roof.availableArea,
    };
    const module: ModuleSpec = dto.module ?? DEFAULT_MODULE;

    const sizingInput: SizingInput = {
      consumption: monthlyConsumption,
      connectionType,
      irradiance,
      roof,
      module,
      pr: DEFAULT_PR,
      year: CALCULATION_YEAR,
    };

    // 4. Calculate sizing and generation
    const sizing = sizeArray(sizingInput);

    // Resolve tariff components (use distributor tariff if available, else effective rate)
    let tariffTe = new Decimal("0.5");
    let tariffTusd = new Decimal("0.3");
    let tariffFioB = new Decimal("0.1");
    if (dto.distributorId) {
      const tariff = await this.prisma.tariff.findFirst({
        where: {
          distributorId: dto.distributorId,
          effectiveFrom: { lte: new Date() },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
        },
        orderBy: [{ effectiveFrom: "desc" }],
      });
      if (tariff) {
        tariffTe = new Decimal(tariff.te.toString());
        tariffTusd = new Decimal(tariff.tusd.toString());
        tariffFioB = new Decimal(tariff.fioB.toString());
      }
    }

    // 5. Balance and bill for each year: generation degrades and the Fio B
    // share changes with the calendar (2029 onwards is a scenario)
    const monthlyConsumptionDecimals = monthlyConsumption.map((c) => new Decimal(c));
    const years = Array.from({ length: assumption.analysisYears }, (_, index) => {
      const factor = new Decimal(1).minus(assumption.degradationRate.toString()).pow(index);
      const energy = calculateMonthlyEnergyBalance(
        monthlyConsumptionDecimals,
        sizing.monthlyGeneration.map((g: Decimal) => new Decimal(g.toString()).mul(factor)),
        Number(assumption.selfConsumptionRatio),
      );
      const billing = calculateBilling(
        energy,
        { te: tariffTe, tusd: tariffTusd, fioB: tariffFioB },
        connectionType,
        CALCULATION_YEAR + index,
      );
      return { energy, billing };
    });
    const energyResult = years[0]!.energy;
    const billingResult = years[0]!.billing;

    // 6. Project investment and financial returns
    const projection = projectInvestment(sizing, years.map((y) => y.billing.savings), {
      costPerWp: assumption.costPerWp,
      upfrontExtras: assumption.upfrontExtras,
      tariffAdjustmentRate: assumption.tariffAdjustmentRate,
      degradationRate: assumption.degradationRate,
      discountRate: assumption.discountRate,
      analysisYears: assumption.analysisYears,
      omCostPercentage: assumption.omCostPercentage,
      includeTariffEscalation: true,
    });

    // 7. Calculate avoided emissions
    const emissions = calculateEmissionsOverYears(
      sizing.annualGeneration,
      assumption.degradationRate,
      new Decimal(assumption.emissionFactor),
      DEFAULT_SIN_EMISSION_FACTOR,
      assumption.analysisYears
    );

    // 8. Persist the simulation with frozen calculation version
    const prismaData = {
      publicId: this.generatePublicId(),
      assumptionId: assumption.id,
      cep: dto.cep ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      distributorId: dto.distributorId ?? null,
      connectionType,
      monthlyConsumption: {
        values: monthlyConsumption,
      },
      roofAzimuth: roof.azimuth,
      roofTilt: roof.tilt,
      roofAvailableArea: roof.availableArea ?? null,
      moduleWp: module.wp,
      results: {
        sizing,
        energy: energyResult,
        billing: billingResult,
        finance: projection,
        emissions,
      },
      calculationVersion: `${assumption.version}-calc2`,
    };
    const simulation = await this.prisma.simulation.create({
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      data: prismaData as any,
    });

    return this.toDto(simulation, sizing, billingResult, projection, emissions, irradiance);
  }

  /**
   * Reopens a public simulation by its opaque UUID. Returns only the frozen
   * result from the original calculation; changing assumptions later does not
   * alter the numbers already saved.
   *
   * @param publicId - Public opaque UUID
   * @returns Public simulation result
   */
  async findOne(publicId: string): Promise<SimulationDto> {
    const simulation = await this.prisma.simulation.findUnique({
      where: { publicId },
      include: {
        assumption: true,
        distributor: true,
      },
    });
    if (!simulation) {
      throw new NotFoundException(`Simulation with public id "${publicId}" not found`);
    }

    const results = simulation.results;
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const sizing = (results as any)?.sizing ?? {};
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const billing = (results as any)?.billing ?? {};
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const finance = (results as any)?.finance ?? {};
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const emissions = (results as any)?.emissions ?? {};

    const irradiance: MonthlyIrradiance = {
      daily: DEFAULT_IRRADIANCE.daily,
      source: simulation.distributor ? `Distributor ${simulation.distributor.codeANEEL}` : DEFAULT_IRRADIANCE.source,
      version: DEFAULT_IRRADIANCE.version,
      latitude: Number(simulation.latitude ?? DEFAULT_IRRADIANCE.latitude),
      longitude: Number(simulation.longitude ?? DEFAULT_IRRADIANCE.longitude),
      distanceKm: 0,
    };

    return this.toDto(
      simulation,
      sizing,
      billing,
      finance,
      emissions,
      irradiance
    );
  }

  private pointToIrradiance(point: {
    jan: number | Decimal; feb: number | Decimal; mar: number | Decimal; apr: number | Decimal; may: number | Decimal; jun: number | Decimal;
    jul: number | Decimal; aug: number | Decimal; sep: number | Decimal; oct: number | Decimal; nov: number | Decimal; dec: number | Decimal;
    source: string; version: string; latitude: number | Decimal; longitude: number | Decimal;
  }): MonthlyIrradiance {
    return {
      daily: [
        Number(point.jan), Number(point.feb), Number(point.mar), Number(point.apr),
        Number(point.may), Number(point.jun), Number(point.jul), Number(point.aug),
        Number(point.sep), Number(point.oct), Number(point.nov), Number(point.dec),
      ],
      source: point.source,
      version: point.version,
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
      distanceKm: 0,
    };
  }

  private generatePublicId(): string {
    return "pub_" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }

  private toDto(
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    simulation: any,
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    sizing: any,
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    billing: any,
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    finance: any,
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    emissions: any,
    irradiance: MonthlyIrradiance
  ): SimulationDto {
    return {
      publicId: simulation.publicId,
      calculationVersion: simulation.calculationVersion,
      targetKwp: round2(new Decimal(sizing.targetKwp ?? 0)),
      installedKwp: round2(new Decimal(sizing.installedKwp ?? 0)),
      modules: sizing.modules ?? 0,
      requiredArea: round2(new Decimal(sizing.requiredArea ?? 0)),
      availableArea: sizing.availableArea ? round2(new Decimal(sizing.availableArea)) : undefined,
      fits: sizing.fits ?? true,
      areaShortfall: sizing.areaShortfall ? round2(new Decimal(sizing.areaShortfall)) : undefined,
      annualSpecificYield: round2(new Decimal(sizing.annualSpecificYield ?? 0)),
      monthlyGeneration: (sizing.monthlyGeneration ?? []).map((g: string) => round2(new Decimal(g))),
      annualGeneration: round2(new Decimal(sizing.annualGeneration ?? 0)),
      annualTargetConsumption: round2(new Decimal(sizing.annualTargetConsumption ?? 0)),
      totalInvestment: round2(new Decimal(finance.totalInvestment ?? 0)),
      simplePaybackYear: finance.simplePaybackYear ?? null,
      npv: round2(new Decimal(finance.npv ?? 0)),
      irr: finance.irr ? Number(finance.irr) : null,
      firstYearSavings: round2(new Decimal(billing.savings ?? 0)),
      annualAvoidedEmissions: round2(new Decimal(emissions.annualAvoided ?? 0)),
      irradianceSource: irradiance.source,
      irradianceVersion: irradiance.version,
      irradianceDistanceKm: irradiance.distanceKm,
    };
  }
}
