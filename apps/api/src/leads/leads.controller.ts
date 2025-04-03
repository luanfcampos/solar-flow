/**
 * Controller de leads.
 * Expõe POST /v1/leads para registrar o pedido de proposta com consentimento.
 */

import {
  Body, Controller, Headers, Post, Req,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiHeader } from "@nestjs/swagger";
import { LeadsService } from "./leads.service";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateLeadResponseDto } from "./dto/lead.dto";
import type { Request } from "express";

@Controller("leads")
@ApiTags("leads")
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @ApiOperation({
    summary: "Registra um pedido de proposta",
    description:
      "Cria um lead com consentimento explícito e uma proposta em status pending. " +
      "A entrega da proposta é processada de forma assíncrona pela fila BullMQ. " +
      "Use o cabeçalho Idempotency-Key para enviar novamente com segurança.",
  })
  @ApiBody({ type: CreateLeadDto })
  @ApiHeader({
    name: "idempotency-key",
    description:
      "Chave idempotente opcional. Mesma chave + mesmo corpo reproduz a proposta existente; " +
      "mesma chave + corpo diferente retorna 409.",
    required: false,
  })
  @ApiResponse({
    status: 201,
    description: "Lead e proposta criados com sucesso",
    type: CreateLeadResponseDto,
  })
  @ApiResponse({ status: 200, description: "Pedido idempotente reproduzido (mesma chave e corpo)" })
  @ApiResponse({ status: 400, description: "Dados inválidos ou consentimento não informado" })
  @ApiResponse({ status: 409, description: "Chave idempotente já usada com corpo diferente" })
  create(
    @Body() dto: CreateLeadDto,
    @Headers("idempotency-key") idempotencyKey?: string,
    @Req() req?: Request,
  ): Promise<CreateLeadResponseDto> {
    return this.leadsService.create(dto, idempotencyKey, req?.ip);
  }
}
