/**
 * Libera a consulta de status para quem tem o token opaco da proposta (link
 * recebido por e-mail, dentro do prazo) ou um access token válido.
 */

import { Injectable, CanActivate, ExecutionContext } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Injectable()
export class ProposalAccessGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = request.query["token"];
    if (typeof token === "string" && token) {
      const proposal = await this.prisma.proposal.findFirst({
        where: {
          id: String(request.params["id"]),
          downloadToken: token,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (proposal) {
        return true;
      }
    }
    return new JwtAuthGuard(this.jwt, this.config).canActivate(context);
  }
}
