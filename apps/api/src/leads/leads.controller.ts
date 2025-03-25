/**
 * Controller de leads.
 * Expõe POST /v1/leads para registrar o pedido de proposta com consentimento.
 */

import { Body, Controller, Post } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from "@nestjs/swagger";
import { LeadsService } from "./leads.service";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateLeadResponseDto } from "./dto/lead.dto";

@Controller("leads")
@ApiTags("leads")
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @ApiOperation({
    summary: "Registra um pedido de proposta",
    description:
      "Cria um lead com consentimento explícito e uma proposta em status pending. " +
      "A entrega da proposta é processada de forma assíncrona pela fila BullMQ.",
  })
  @ApiBody({ type: CreateLeadDto })
  @ApiResponse({
    status: 201,
    description: "Lead e proposta criados com sucesso",
    type: CreateLeadResponseDto,
  })
  @ApiResponse({ status: 400, description: "Dados inválidos ou consentimento não informado" })
  create(@Body() dto: CreateLeadDto): Promise<CreateLeadResponseDto> {
    return this.leadsService.create(dto);
  }
}
