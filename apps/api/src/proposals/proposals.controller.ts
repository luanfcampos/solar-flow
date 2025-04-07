/**
 * Controller de propostas.
 * Expõe GET /v1/proposals/{id}/status para consultar o status e
 * GET /v1/proposals/{id}/download para validar o token e emitir URL assinada
 * curta de download do PDF (válida pelo prazo restante, máximo 7 dias).
 */

import {
  Controller, Get, Param, Query, NotFoundException, Post,
  Res, UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from "@nestjs/swagger";
import { ProposalsService } from "./proposals.service";
import type { Response } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { ProposalAccessGuard } from "./proposal-access.guard";

@Controller("proposals")
@ApiTags("proposals")
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @Get(":id/status")
  @UseGuards(ProposalAccessGuard)
  @ApiOperation({
    summary: "Consulta o status de uma proposta",
    description:
      "Retorna o status da proposta (pending, sent, downloaded, expired) e, " +
      "se já enviada, o token de download e a expiração do link. " +
      "Requer autenticação ou o token opaco da proposta.",
  })
  @ApiParam({ name: "id", type: String, description: "UUID da proposta" })
  @ApiResponse({ status: 200, description: "Status da proposta" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 404, description: "Proposta não encontrada" })
  async status(@Param("id") id: string) {
    return this.proposalsService.getStatus(id);
  }

  @Get(":id/download")
  @ApiOperation({
    summary: "Valida o token e retorna URL assinada curta de download",
    description:
      "Valida o token opaco e a expiração (máximo 7 dias) e retorna uma URL " +
      "assinada curta para download do PDF privado. Limitada pelo prazo restante.",
  })
  @ApiParam({ name: "id", type: String, description: "UUID da proposta" })
  @ApiQuery({ name: "token", type: String, description: "Token opaco de download" })
  @ApiResponse({ status: 200, description: "URL assinada de download" })
  @ApiResponse({ status: 403, description: "Token inválido ou link expirado" })
  @ApiResponse({ status: 404, description: "Proposta não encontrada" })
  async download(@Param("id") id: string, @Query("token") token: string) {
    if (!token) {
      throw new NotFoundException("Download token is required");
    }
    const proposalId = await this.proposalsService.authorizeDownload(id, token);
    return {
      proposalId,
      url: `/v1/proposals/${id}/file?token=${encodeURIComponent(token)}`,
    };
  }

  @Post(":id/send-email")
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Reenvia o link da proposta por e-mail",
    description:
      "Envia o link da aplicação para o e-mail do solicitante. O link é válido " +
      "por sete dias. Em modo demo, grava na caixa de saída local.",
  })
  @ApiParam({ name: "id", type: String, description: "UUID da proposta" })
  @ApiResponse({ status: 200, description: "E-mail enfileirado para envio" })
  @ApiResponse({ status: 403, description: "Proposta ainda não enviada" })
  @ApiResponse({ status: 404, description: "Proposta não encontrada" })
  async sendEmail(@Param("id") id: string) {
    return this.proposalsService.sendProposalEmail(id);
  }

  @Get(":id/file")
  @ApiOperation({
    summary: "Faz o download do PDF privado da proposta",
    description:
      "Valida o token e a expiração e retorna o conteúdo do PDF armazenado de " +
      "forma privada. Limitada pelo prazo restante do link (máximo 7 dias).",
  })
  @ApiParam({ name: "id", type: String, description: "UUID da proposta" })
  @ApiQuery({ name: "token", type: String, description: "Token opaco de download" })
  @ApiResponse({ status: 200, description: "PDF da proposta" })
  @ApiResponse({ status: 403, description: "Token inválido ou link expirado" })
  @ApiResponse({ status: 404, description: "Proposta ou arquivo não encontrado" })
  async file(
    @Param("id") id: string,
    @Query("token") token: string,
    @Res() res: Response,
  ) {
    if (!token) {
      throw new NotFoundException("Download token is required");
    }
    const { buffer, fileName } = await this.proposalsService.getProposalFile(id, token);
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `attachment; filename="${fileName}"`);
    res.set("Content-Length", String(buffer.length));
    return res.send(buffer);
  }
}
