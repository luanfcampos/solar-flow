/**
 * Tariffs service.
 * Resolves electricity tariffs (TE/TUSD/Fio B) by distributor, subgroup,
 * modality and validity period, without ambiguity.
 * Detects gaps and overlapping date ranges.
 */

import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- PrismaService is injected at runtime by NestJS DI
import { PrismaService } from "../prisma/prisma.service";
import type { Tariff } from "@prisma/client";
import type { TariffCurrentQueryDto } from "./dto/tariff.dto";
import type { TariffComponentsDto } from "./dto/tariff.dto";

/** Error thrown when multiple overlapping tariff ranges exist for the same criteria. */
export class OverlappingTariffError extends Error {
  constructor(public readonly distributorId: string, public readonly subgroup: string, public readonly modality: string) {
    super(
      `Overlapping tariff validity ranges for distributor ${distributorId}, subgroup ${subgroup}, modality ${modality}`,
    );
    this.name = "OverlappingTariffError";
  }
}

/** Error thrown when no tariff covers the requested date for the given criteria. */
export class TariffGapError extends Error {
  constructor(public readonly distributorId: string, public readonly subgroup: string, public readonly modality: string, public readonly date: string) {
    super(
      `No tariff in force for distributor ${distributorId}, subgroup ${subgroup}, modality ${modality} on ${date}`,
    );
    this.name = "TariffGapError";
  }
}

@Injectable()
export class TariffsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the tariff in force for a distributor on a given date.
   * Validates that exactly one tariff matches the criteria (no gaps, no overlaps).
   *
   * @param dto - Query parameters (distributorId, optional subgroup/modality/effectiveDate)
   */
  async resolveCurrent(dto: TariffCurrentQueryDto): Promise<TariffComponentsDto> {
    const referenceDate = dto.effectiveDate
      ? new Date(dto.effectiveDate)
      : new Date();

    const where: Record<string, unknown> = {
      distributorId: dto.distributorId,
    };

    if (dto.subgroup) {
      where["subgroup"] = dto.subgroup;
    }
    if (dto.modality) {
      where["modality"] = dto.modality;
    }

    // All tariffs for this distributor that cover the reference date:
    // effectiveFrom <= referenceDate AND (effectiveTo IS NULL OR effectiveTo >= referenceDate)
    const covering = await this.prisma.tariff.findMany({
      where: {
        ...where,
        effectiveFrom: { lte: referenceDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: referenceDate } }],
      },
      orderBy: [{ effectiveFrom: "desc" }],
    });

    if (covering.length === 0) {
      // Check whether a gap exists: any tariff for these criteria at all?
      const anyTariff = await this.prisma.tariff.findFirst({
        where: {
          distributorId: dto.distributorId,
          ...(dto.subgroup ? { subgroup: dto.subgroup } : {}),
          ...(dto.modality ? { modality: dto.modality } : {}),
        },
        orderBy: [{ effectiveFrom: "asc" }],
      });

      if (!anyTariff) {
        throw new NotFoundException(
          `No tariff found for distributor ${dto.distributorId}` +
            (dto.subgroup ? `, subgroup ${dto.subgroup}` : "") +
            (dto.modality ? `, modality ${dto.modality}` : ""),
        );
      }

      throw new TariffGapError(
        dto.distributorId,
        dto.subgroup ?? "",
        dto.modality ?? "",
        referenceDate.toISOString(),
      );
    }

    if (covering.length > 1) {
      // Ambiguity: overlapping validity ranges for the same criteria.
      throw new ConflictException(
        `Multiple overlapping tariffs in force for distributor ${dto.distributorId}` +
          (dto.subgroup ? `, subgroup ${dto.subgroup}` : "") +
          (dto.modality ? `, modality ${dto.modality}` : "") +
          ` on ${referenceDate.toISOString()}. Provide subgroup and modality to disambiguate.`,
      );
    }

    return this.toDto(covering[0]!);
  }

  /**
   * Lists all tariffs for a distributor, ordered by validity start.
   * Useful for auditing gaps and transitions.
   */
  async listByDistributor(distributorId: string): Promise<TariffComponentsDto[]> {
    const tariffs = await this.prisma.tariff.findMany({
      where: { distributorId },
      orderBy: [{ effectiveFrom: "asc" }],
    });
    return tariffs.map((t) => this.toDto(t));
  }

  private toDto(tariff: Tariff): TariffComponentsDto {
    return {
      te: tariff.te.toString(),
      tusd: tariff.tusd.toString(),
      fioB: tariff.fioB.toString(),
      subgroup: tariff.subgroup,
      modality: tariff.modality,
      effectiveFrom: tariff.effectiveFrom.toISOString(),
      effectiveTo: tariff.effectiveTo?.toISOString() ?? null,
      distributorId: tariff.distributorId,
    };
  }
}
