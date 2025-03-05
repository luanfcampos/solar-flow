/**
 * Distributors controller.
 * Exposes GET /v1/distributors?uf= to list distributors, optionally filtered by UF.
 */

import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from "@nestjs/swagger";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- DistributorsService is injected at runtime by NestJS DI
import { DistributorsService } from "./distributors.service";
import type { DistributorQueryDto } from "./dto/distributor.dto";
import { DistributorDto } from "./dto/distributor.dto";

@Controller("distributors")
@ApiTags("tariffs")
export class DistributorsController {
  constructor(private readonly distributorsService: DistributorsService) {}

  @Get()
  @ApiOperation({
    summary: "List distributors",
    description: "Lists electricity distributors. Optionally filter by UF (state).",
  })
  @ApiQuery({
    name: "uf",
    required: false,
    type: String,
    description: "State abbreviation (e.g., MG)",
  })
  @ApiResponse({
    status: 200,
    description: "List of distributors",
    type: [DistributorDto],
  })
  list(@Query() query: DistributorQueryDto): Promise<DistributorDto[]> {
    return this.distributorsService.findAll(query.uf);
  }
}
