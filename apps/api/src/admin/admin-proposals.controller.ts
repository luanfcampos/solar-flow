/** Acesso da equipe da instaladora ao PDF de uma proposta. */

import { Controller, Get, NotFoundException, Param, Res, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { CurrentUser, type StaffUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { privateDir } from "../common/private-dir";
import { PrismaService } from "../prisma/prisma.service";
import { signedProposalUrl } from "../proposals/s3-download";
import { AuditService } from "./audit.service";

@Controller("admin/proposals")
@ApiTags("admin-proposals")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminProposalsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get(":id/download")
  @ApiOperation({ summary: "URL curta do S3, ou null no modo demo" })
  async download(
    @Param("id") id: string,
    @CurrentUser() user: StaffUser,
  ): Promise<{ url: string | null }> {
    const proposal = await this.find(id);
    const url = await signedProposalUrl(proposal.id, new Date(Date.now() + 300_000));
    // No modo demo o acesso é registrado quando o arquivo é servido.
    if (url) await this.logAccess(user, proposal.id);
    return { url };
  }

  // Não altera o status da proposta: o link do cliente continua valendo.
  @Get(":id/file")
  @ApiOperation({ summary: "PDF privado da proposta (modo demo)" })
  async file(
    @Param("id") id: string,
    @CurrentUser() user: StaffUser,
    @Res() res: Response,
  ): Promise<void> {
    const proposal = await this.find(id);
    const path = join(privateDir(), "proposals", `${proposal.id}.pdf`);
    if (!existsSync(path)) throw new NotFoundException("O PDF desta proposta não está mais disponível. Peça uma nova proposta.");
    await this.logAccess(user, proposal.id);
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `attachment; filename="${proposal.id}.pdf"`);
    res.send(readFileSync(path));
  }

  private logAccess(user: StaffUser, proposalId: string): Promise<void> {
    return this.audit.logEvent({
      type: "proposal_accessed",
      actorRole: user.role,
      actorId: user.sub,
      targetType: "proposal",
      targetId: proposalId,
      summary: "PDF da proposta acessado pelo painel",
    });
  }

  /** Só propostas geradas têm arquivo; o ID é validado contra o banco. */
  private async find(id: string): Promise<{ id: string }> {
    const proposal = await this.prisma.proposal.findFirst({
      where: { id, status: { in: ["sent", "downloaded"] } },
      select: { id: true },
    });
    if (!proposal) throw new NotFoundException("Proposta sem arquivo disponível");
    return proposal;
  }
}
