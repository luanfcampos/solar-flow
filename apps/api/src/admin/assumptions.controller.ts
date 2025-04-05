/**
 * Controller de versionamento de premissas.
 * Expõe GET e PUT /v1/admin/assumptions para ler e publicar novas versões.
 * Requer autenticação (JWT) e papel de admin.
 */

import {
  Controller,
  Get,
  Put,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from "@nestjs/swagger";
import { AssumptionsService } from "./assumptions.service";
import { PublishAssumptionDto } from "./dto/publish-assumption.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("admin/assumptions")
@ApiTags("admin-assumptions")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssumptionsController {
  constructor(private readonly assumptionsService: AssumptionsService) {}

  @Get()
  @Roles("admin", "sales")
  @ApiOperation({ summary: "Lista versões de premissas" })
  @ApiResponse({ status: 200, description: "Lista de versões de premissas" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  list() {
    return this.assumptionsService.listAssumptions();
  }

  @Put()
  @Roles("admin")
  @ApiOperation({ summary: "Publica nova versão de premissas (somente admin)" })
  @ApiBody({ type: PublishAssumptionDto })
  @ApiResponse({ status: 200, description: "Nova versão publicada" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  async publish(@Body() dto: PublishAssumptionDto) {
    return this.assumptionsService.publishAssumption(dto);
  }
}
