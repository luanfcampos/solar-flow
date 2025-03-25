/**
 * DTO de saída da criação de lead.
 * Expõe apenas dados do lead e da proposta; sem dados internos da fila.
 */

export class LeadDto {
  id!: string;
  name!: string;
  email!: string;
  phone!: string;
  consent!: boolean;
  consentAt!: Date;
  consentVersion!: string;
  status!: string;
  retentionUntil!: Date;
  createdAt!: Date;
}

export class CreateLeadResponseDto {
  lead!: LeadDto;
  proposal!: {
    id: string;
    status: string;
    idempotencyKey: string;
  };
}
