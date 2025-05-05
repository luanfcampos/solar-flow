/**
 * Simulations service.
 * Recalculates the solar estimate using the solar engine, freezes the
 * assumption version, and persists the public simulation result.
 */

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  sizeArray,
  calculateMonthlyEnergyBalance,
  calculateBilling,
  projectInvestment,
  calculateEmissionsOverYears,
  emissionFactorSource,
  type SizingInput,
  type MonthlyIrradiance,
  type PerformanceRatio,
  type RoofGeometry,
  type ModuleSpec,
  type ConnectionType,
} from "@solar-flow/solar-engine";
import { Decimal } from "decimal.js";
import { CreateSimulationDto, AssumptionOverridesDto } from "./dto/simulation.dto";
import { SimulationDto } from "./dto/simulation.dto";

/** Default module specification when none is provided (500 Wp, 2.2 m²). */
const DEFAULT_MODULE: ModuleSpec = { wp: 500, area: 2.2 };

/** Default performance ratio (80%). */
const DEFAULT_PR: PerformanceRatio = { value: 0.80, description: "System losses (inverter, wiring, soiling, etc.)" };

/** Farthest irradiation point accepted as representative of a site. */
const MAX_IRRADIANCE_DISTANCE_KM = 50;

const DEMO_TARIFF_SOURCE =
  "Demonstração: valores fictícios (TE 0,50, TUSD 0,30 e Fio B 0,10 R$/kWh)";

/** Great-circle distance between two coordinates, in km. */
function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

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

const isDemo = (point: { source: string }): boolean => point.source.includes("Demonstração");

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

    // 2. Resolve irradiance: nearest point within the accepted distance
    const irradiance = await this.nearestIrradiance(dto.latitude, dto.longitude);

    // 3. Build the sizing input
    const connectionType = dto.connectionType as ConnectionType;
    const monthlyConsumption = toMonthlyArray(
      dto.monthlyConsumptionValues ?? dto.monthlyConsumption ?? 0
    );
    const roof: RoofGeometry = {
      azimuth: dto.roof.azimuth,
      tilt: dto.roof.tilt,
      availableArea: dto.roof.availableArea,
    };
    const module: ModuleSpec = dto.module ?? DEFAULT_MODULE;

    // A transição do Fio B segue o calendário, a partir do ano da simulação.
    const calculationYear = new Date().getFullYear();

    const sizingInput: SizingInput = {
      consumption: monthlyConsumption,
      connectionType,
      irradiance,
      roof,
      module,
      pr: DEFAULT_PR,
      year: calculationYear,
      limitToArea: dto.limitToArea,
    };

    // 4. Calculate sizing and generation
    const sizing = sizeArray(sizingInput);

    // Resolve tariff components (use distributor tariff if available, else effective rate)
    let tariffTe = new Decimal("0.5");
    let tariffTusd = new Decimal("0.3");
    let tariffFioB = new Decimal("0.1");
    let tariffSource = DEMO_TARIFF_SOURCE;
    if (dto.distributorId) {
      const tariff = await this.prisma.tariff.findFirst({
        where: {
          distributorId: dto.distributorId,
          subgroup: dto.subgroup ?? "B1",
          modality: "Convencional",
          effectiveFrom: { lte: new Date() },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
        },
        orderBy: [{ effectiveFrom: "desc" }],
      });
      if (tariff) {
        tariffTe = new Decimal(tariff.te.toString());
        tariffTusd = new Decimal(tariff.tusd.toString());
        tariffFioB = new Decimal(tariff.fioB.toString());
        const date = (value: Date): string => value.toISOString().slice(0, 10);
        tariffSource =
          `${tariff.source ?? "Tarifa cadastrada"}, ${tariff.subgroup}, ` +
          `vigente desde ${date(tariff.effectiveFrom)}` +
          (tariff.resolution ? `, ${tariff.resolution}` : "") +
          (tariff.collectedAt ? ` (coletada em ${date(tariff.collectedAt)})` : "") +
          ". Impostos, bandeiras e iluminação pública não incluídos";
      }
    }

    // Active version, with the values the user chose to change
    const chosen = (name: Exclude<keyof AssumptionOverridesDto, "fioBShareFrom2029">): number =>
      dto.assumptions?.[name] ?? Number(assumption[name]);
    const premises: Required<AssumptionOverridesDto> = {
      costPerWp: chosen("costPerWp"),
      upfrontExtras: chosen("upfrontExtras"),
      tariffAdjustmentRate: chosen("tariffAdjustmentRate"),
      degradationRate: chosen("degradationRate"),
      discountRate: chosen("discountRate"),
      omCostPercentage: chosen("omCostPercentage"),
      selfConsumptionRatio: chosen("selfConsumptionRatio"),
      fioBShareFrom2029: dto.assumptions?.fioBShareFrom2029 ?? 1,
    };
    const customized = (Object.keys(premises) as Array<keyof AssumptionOverridesDto>).some(
      (name) =>
        premises[name] !==
        (name === "fioBShareFrom2029" ? 1 : Number(assumption[name])),
    );

    // 5. Balance and bill for each year: generation degrades and the Fio B
    // share changes with the calendar (2029 onwards is a scenario)
    const monthlyConsumptionDecimals = monthlyConsumption.map((c) => new Decimal(c));
    const years = Array.from({ length: assumption.analysisYears }, (_, index) => {
      const factor = new Decimal(1).minus(premises.degradationRate).pow(index);
      const energy = calculateMonthlyEnergyBalance(
        monthlyConsumptionDecimals,
        sizing.monthlyGeneration.map((g: Decimal) => new Decimal(g.toString()).mul(factor)),
        premises.selfConsumptionRatio,
      );
      const billing = calculateBilling(
        energy,
        { te: tariffTe, tusd: tariffTusd, fioB: tariffFioB },
        connectionType,
        calculationYear + index,
        premises.fioBShareFrom2029,
      );
      return { energy, billing };
    });
    const energyResult = years[0]!.energy;
    const billingResult = years[0]!.billing;

    // 6. Project investment and financial returns
    const projection = projectInvestment(sizing, years.map((y) => y.billing.savings), {
      costPerWp: new Decimal(premises.costPerWp),
      upfrontExtras: new Decimal(premises.upfrontExtras),
      tariffAdjustmentRate: new Decimal(premises.tariffAdjustmentRate),
      degradationRate: new Decimal(premises.degradationRate),
      discountRate: new Decimal(premises.discountRate),
      analysisYears: assumption.analysisYears,
      omCostPercentage: new Decimal(premises.omCostPercentage),
      includeTariffEscalation: true,
    });

    // 7. Calculate avoided emissions
    const emissions = calculateEmissionsOverYears(
      sizing.annualGeneration,
      new Decimal(premises.degradationRate),
      new Decimal(assumption.emissionFactor),
      emissionFactorSource(new Decimal(assumption.emissionFactor)),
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
        irradiance: {
          source: irradiance.source,
          version: irradiance.version,
          distanceKm: irradiance.distanceKm,
        },
        tariff: { source: tariffSource },
        assumptions: premises,
        calculationYear,
      },
      calculationVersion: `${assumption.version}-calc3${customized ? "-custom" : ""}`,
    };
    const simulation = await this.prisma.simulation.create({
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      data: prismaData as any,
    });

    return this.toDto(simulation, {
      sizing,
      billing: billingResult,
      finance: projection,
      emissions,
      irradiance,
      tariff: { source: tariffSource },
      assumptions: premises,
      consumption: monthlyConsumption,
    });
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

    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const results = (simulation.results ?? {}) as any;
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const consumption = (simulation.monthlyConsumption as any)?.values ?? [];

    return this.toDto(simulation, { ...results, consumption });
  }

  private async nearestIrradiance(
    latitude: number,
    longitude: number,
  ): Promise<MonthlyIrradiance> {
    // Bounding box slightly larger than the accepted distance. It holds about
    // two hundred atlas points, so only what picks one of them is read here.
    const points = await this.prisma.irradiancePoint.findMany({
      where: {
        latitude: { gte: latitude - 0.6, lte: latitude + 0.6 },
        longitude: { gte: longitude - 0.7, lte: longitude + 0.7 },
      },
      select: { id: true, latitude: true, longitude: true, source: true },
    });
    const nearest = points
      .map((point) => ({
        point,
        km: distanceKm(latitude, longitude, Number(point.latitude), Number(point.longitude)),
      }))
      // O dado do atlas vale mais que o ponto de demonstração, mesmo um pouco
      // mais distante.
      .sort((a, b) => Number(isDemo(a.point)) - Number(isDemo(b.point)) || a.km - b.km)
      .find((candidate) => candidate.km <= MAX_IRRADIANCE_DISTANCE_KM);

    if (!nearest) {
      throw new BadRequestException(
        `Não há dados de irradiação a até ${MAX_IRRADIANCE_DISTANCE_KM} km deste ponto. ` +
          "A base de demonstração cobre a região de Viçosa, MG.",
      );
    }
    const chosen = await this.prisma.irradiancePoint.findUniqueOrThrow({
      where: { id: nearest.point.id },
    });
    return { ...this.pointToIrradiance(chosen), distanceKm: nearest.km };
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
    results: any,
  ): SimulationDto {
    const sizing = results.sizing ?? {};
    const billing = results.billing ?? {};
    const finance = results.finance ?? {};
    const emissions = results.emissions ?? {};
    const money = (value: unknown): string =>
      round2(new Decimal(String(value ?? 0)));

    return {
      publicId: simulation.publicId,
      calculationVersion: simulation.calculationVersion,
      targetKwp: money(sizing.targetKwp),
      installedKwp: money(sizing.installedKwp),
      modules: sizing.modules ?? 0,
      requiredArea: money(sizing.requiredArea),
      availableArea: sizing.availableArea ? money(sizing.availableArea) : undefined,
      fits: sizing.fits ?? true,
      areaShortfall: sizing.areaShortfall ? money(sizing.areaShortfall) : undefined,
      annualSpecificYield: money(sizing.annualSpecificYield),
      monthlyGeneration: (sizing.monthlyGeneration ?? []).map(money),
      annualGeneration: money(sizing.annualGeneration),
      annualTargetConsumption: money(sizing.annualTargetConsumption),
      monthlyConsumption: results.consumption ?? [],
      totalInvestment: money(finance.totalInvestment),
      simplePaybackYear: finance.simplePaybackYear ?? null,
      discountedPaybackYear: finance.discountedPaybackYear ?? null,
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      cashFlows: (finance.cashFlows ?? []).map((flow: any) => ({
        year: flow.year,
        netCashFlow: money(flow.netCashFlow),
        cumulativeCashFlow: money(flow.cumulativeCashFlow),
      })),
      npv: money(finance.npv),
      irr: finance.irr ? Number(finance.irr) : null,
      firstYearSavings: money(billing.savings),
      annualAvoidedEmissions: money(emissions.annualAvoided),
      cumulativeAvoidedEmissions: money(emissions.cumulativeAvoided),
      assumptions: results.assumptions,
      emissionSource: emissions.source?.name ?? "Não registrada",
      tariffSource: results.tariff?.source ?? "Não registrada",
      irradianceSource: results.irradiance?.source ?? "Não registrada",
      irradianceVersion: results.irradiance?.version ?? "",
      irradianceDistanceKm: results.irradiance?.distanceKm ?? 0,
    };
  }
}
