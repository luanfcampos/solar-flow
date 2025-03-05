/**
 * Tariffs controller.
 * Exposes GET /v1/tariffs/current to resolve the tariff in force for a distributor,
 * subgroup and modality, without ambiguity.
 */

import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from "@nestjs/swagger";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- TariffsService is injected at runtime by NestJS DI
import { TariffsService } from "./tariffs.service";
import type { TariffCurrentQueryDto } from "./dto/tariff.dto";
import { TariffComponentsDto } from "./dto/tariff.dto";

@Controller("tariffs")
@ApiTags("tariffs")
export class TariffsController {
  constructor(private readonly tariffsService: TariffsService) {}

  @Get("current")
  @ApiOperation({
    summary: "Resolve current tariff",
    description:
      "Resolves TE/TUSD/Fio B tariff components for a distributor on a given date. " +
      "Validates validity and rejects ambiguous or missing coverage.",
  })
  @ApiQuery({
    name: "distributorId",
    required: true,
    type: String,
    description: "Distributor UUID",
  })
  @ApiQuery({
    name: "subgroup",
    required: false,
    type: String,
    description: "Subgroup (e.g., B1, B2)",
  })
  @ApiQuery({
    name: "modality",
    required: false,
    type: String,
    description: "Tariff modality",
  })
  @ApiQuery({
    name: "effectiveDate",
    required: false,
    type: String,
    description: "Reference date (ISO 8601). Defaults to now.",
  })
  @ApiResponse({
    status: 200,
    description: "Tariff components in force",
    type: TariffComponentsDto,
  })
  @ApiResponse({
    status: 404,
    description: "No tariff covers the requested criteria",
  })
  @ApiResponse({
    status: 409,
    description: "Overlapping tariff ranges (ambiguity)",
  })
  resolveCurrent(@Query() query: TariffCurrentQueryDto): Promise<TariffComponentsDto> {
    return this.tariffsService.resolveCurrent(query);
  }
}
