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
import { privateDir } from "../common/private-dir";
import { signedProposalUrl } from "./s3-download";

const DOWNLOAD_VALID_FOR_MS = 7 * 24 * 60 * 60 * 1000;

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

    // "downloaded" continua valendo: o link pode ser usado de novo até expirar.
    if (proposal.status !== "sent" && proposal.status !== "downloaded") {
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
   * Autoriza o acesso e devolve de onde baixar: URL assinada curta do S3 ou,
   * no modo demo, o endpoint de arquivo da própria API.
   */
  async getDownloadUrl(id: string, token: string): Promise<{ proposalId: string; url: string }> {
    const proposalId = await this.authorizeDownload(id, token);
    const { expiresAt } = await this.prisma.proposal.findUniqueOrThrow({
      where: { id },
      select: { expiresAt: true },
    });
    const signed = await signedProposalUrl(proposalId, expiresAt!);
    if (!signed) this.localFile(id);
    return {
      proposalId,
      url: signed ?? `/v1/proposals/${id}/file?token=${encodeURIComponent(token)}`,
    };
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

    const webUrl = this.configService.get<string>("webUrl") ?? "http://localhost:3000";
    const proposalLink = `${webUrl}/proposta/${id}?token=${encodeURIComponent(proposal.downloadToken)}`;

    await this.mail.sendProposalLink(proposal.lead.email, proposalLink);

    await this.prisma.proposal.update({ where: { id }, data: { emailStatus: "sent" } });
    this.logger.log("Proposal email sent", { proposalId: id });

    return { messageId: "demo" };
  }

  /**
   * Lê o arquivo PDF privado da proposta para download.
   * Valida o token e a expiração antes de liberar o conteúdo.
   * Usado no modo demo; com S3 o acesso é feito pela URL assinada.
   *
   * @param id - UUID da proposta
   * @param token - Token opaco de download
   * @returns Buffer do PDF e nome do arquivo
   */
  async getProposalFile(id: string, token: string): Promise<{ buffer: Buffer; fileName: string }> {
    await this.authorizeDownload(id, token);

    return { buffer: readFileSync(this.localFile(id)), fileName: `${id}.pdf` };
  }

  /** Caminho do PDF local. Hospedagens sem disco permanente apagam o arquivo. */
  private localFile(id: string): string {
    const filePath = join(privateDir(), "proposals", `${id}.pdf`);
    if (!existsSync(filePath)) {
      throw new NotFoundException("O PDF desta proposta não está mais disponível. Peça uma nova proposta.");
    }
    return filePath;
  }
}
