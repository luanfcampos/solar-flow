/**
 * DTO de resposta do status de uma proposta.
 * Expõe apenas dados seguros: status, token de download (quando enviado) e
 * expiração do link. Sem dados pessoais do lead nem conteúdo da proposta.
 */

export class ProposalStatusDto {
  id!: string;
  status!: string; // pending, sent, downloaded, expired
  downloadToken?: string;
  expiresAt?: Date;
  createdAt!: Date;
}
