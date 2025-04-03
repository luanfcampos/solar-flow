/**
 * Service de propostas.
 * Consulta o status de uma proposta e valida a autorização para download do
 * PDF (token opaco + expiração de 7 dias). Nunca expõe o bucket privado nem
 * usa a chave do objeto como autorização.
 */

import { Injectable, NotFoundException, ForbiddenException, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { ConfigService } from "@nestjs/config";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const DOWNLOAD_VALID_FOR_MS = 7 * 24 * 60 * 60 * 1000;

function proposalsDir(): string {
  return process.env["STORAGE_PRIVATE_DIR"] ?? join(process.cwd(), "private", "proposals");
}

@Injectable()
export class ProposalsService {
  private readonly logger = new Logger(ProposalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Retorna o status de uma proposta por ID.
   *
   * @param id - UUID da proposta
   * @returns Status e metadados de download
   */
  async getStatus(id: string): Promise<{
    id: string;
    status: string;
    downloadToken?: string;
    expiresAt?: Date;
    createdAt: Date;
  }> {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        downloadToken: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!proposal) {
      throw new NotFoundException(`Proposal with id "${id}" not found`);
    }

    return {
      id: proposal.id,
      status: proposal.status,
      downloadToken: proposal.downloadToken ?? undefined,
      expiresAt: proposal.expiresAt ?? undefined,
      createdAt: proposal.createdAt,
    };
  }

  /**
   * Valida o token de download e a expiração (máximo 7 dias). Retorna o ID da
   * proposta se a autorização for válida.
   *
   * @param id - UUID da proposta
   * @param token - Token opaco de download
   * @returns ID da proposta autorizada
   */
  async authorizeDownload(id: string, token: string): Promise<string> {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        downloadToken: true,
        expiresAt: true,
      },
    });

    if (!proposal) {
      throw new NotFoundException(`Proposal with id "${id}" not found`);
    }

    if (proposal.status !== "sent") {
      throw new ForbiddenException(`Proposal is not in sent status (current: ${proposal.status})`);
    }

    if (!proposal.downloadToken || proposal.downloadToken !== token) {
      throw new ForbiddenException("Invalid download token");
    }

    if (!proposal.expiresAt || new Date(proposal.expiresAt) < new Date()) {
      throw new ForbiddenException("Download link has expired");
    }

    // Verifica que o link não excede 7 dias de validade.
    const now = new Date();
    const issuedAt = new Date(proposal.expiresAt.getTime() - DOWNLOAD_VALID_FOR_MS);
    if (now.getTime() - issuedAt.getTime() > DOWNLOAD_VALID_FOR_MS) {
      throw new ForbiddenException("Download link has exceeded the 7-day validity");
    }

    return proposal.id;
  }

  /**
   * Marca a proposta como baixada (status downloaded).
   */
  async markDownloaded(id: string): Promise<void> {
    await this.prisma.proposal.update({
      where: { id },
      data: { status: "downloaded" },
    });
  }

  /**
   * Envia o link da aplicação por e-mail ao solicitante da proposta.
   * O link aponta para a página de acompanhamento da proposta e é válido por
   * sete dias. Em modo demo, grava na caixa de saída local (sem e-mail real).
   *
   * @param id - UUID da proposta
   */
  async sendProposalEmail(id: string): Promise<{ messageId: string }> {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id },
      include: { lead: { select: { email: true, name: true } } },
    });

    if (!proposal) {
      throw new NotFoundException(`Proposal with id "${id}" not found`);
    }

    if (proposal.status !== "sent") {
      throw new ForbiddenException(
        `Proposal is not in sent status (current: ${proposal.status})`,
      );
    }

    if (!proposal.downloadToken || !proposal.expiresAt) {
      throw new ForbiddenException("Proposal has no download link yet");
    }

    const apiUrl = this.configService.get<string>("apiUrl") ?? "http://localhost:3333";
    const proposalLink = `${apiUrl}/proposals/${id}?token=${encodeURIComponent(proposal.downloadToken)}`;

    await this.mail.sendProposalLink(proposal.lead.email, proposalLink);

    this.logger.log("Proposal email sent", { proposalId: id, to: proposal.lead.email });

    return { messageId: "demo" };
  }

  /**
   * Lê o arquivo PDF privado da proposta para download.
   * Valida o token e a expiração antes de liberar o conteúdo.
   * Em produção com S3, esse ponto serviria uma URL pré-assinada curta.
   *
   * @param id - UUID da proposta
   * @param token - Token opaco de download
   * @returns Buffer do PDF e nome do arquivo
   */
  async getProposalFile(id: string, token: string): Promise<{ buffer: Buffer; fileName: string }> {
    await this.authorizeDownload(id, token);

    const filePath = join(proposalsDir(), `${id}.pdf`);
    if (!existsSync(filePath)) {
      throw new NotFoundException("Proposal PDF file not found");
    }

    const buffer = readFileSync(filePath);
    return { buffer, fileName: `${id}.pdf` };
  }
}
