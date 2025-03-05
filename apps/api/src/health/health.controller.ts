/**
 * Health check controller.
 * Provides a simple endpoint to verify the API is running.
 */

import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";

@Controller("health")
@ApiTags("health")
export class HealthController {
  @Get()
  @ApiOperation({ summary: "Health check", description: "Verifica se a API está em execução" })
  @ApiResponse({ status: 200, description: "API está saudável" })
  check() {
    return {
      status: "ok",
      service: "solar-flow-api",
      timestamp: new Date().toISOString(),
    };
  }
}