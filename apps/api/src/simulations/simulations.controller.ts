/**
 * Simulations controller.
 * Exposes POST /v1/simulations to recalculate, save and return a public
 * simulation result, and GET /v1/simulations/{id} to reopen the frozen public
 * content of a previous simulation.
 */

import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiParam } from "@nestjs/swagger";
import { SimulationsService } from "./simulations.service";
import { CreateSimulationDto } from "./dto/simulation.dto";
import { SimulationDto } from "./dto/simulation.dto";

@Controller("simulations")
@ApiTags("simulations")
export class SimulationsController {
  constructor(private readonly simulationsService: SimulationsService) {}

  @Post()
  @ApiOperation({
    summary: "Create a solar simulation",
    description:
      "Recalculates the photovoltaic estimate from the provided inputs, freezes " +
      "the active assumption version, and returns a public opaque ID.",
  })
  @ApiBody({ type: CreateSimulationDto })
  @ApiResponse({
    status: 201,
    description: "Simulation result with public ID",
    type: SimulationDto,
  })
  @ApiResponse({ status: 400, description: "Invalid input" })
  @ApiResponse({ status: 429, description: "Too many requests from this IP" })
  create(@Body() dto: CreateSimulationDto): Promise<SimulationDto> {
    return this.simulationsService.create(dto);
  }

  @Get(":publicId")
  @ApiOperation({
    summary: "Reopen a public simulation",
    description:
      "Returns only the frozen public content of a previous simulation. " +
      "Changing assumptions later does not alter the saved numbers.",
  })
  @ApiParam({ name: "publicId", type: String, description: "Public opaque UUID" })
  @ApiResponse({
    status: 200,
    description: "Frozen public simulation result",
    type: SimulationDto,
  })
  @ApiResponse({ status: 404, description: "Simulation not found" })
  findOne(@Param("publicId") publicId: string): Promise<SimulationDto> {
    return this.simulationsService.findOne(publicId);
  }
}
