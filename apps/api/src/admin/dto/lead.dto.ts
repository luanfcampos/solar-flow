/**
 * DTO de saída de lead para o painel da instaladora.
 * Expõe dados do lead e resumo das propostas associadas.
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
  updatedAt!: Date;
  proposalCount!: number;
}

export class LeadsPageDto {
  items!: LeadDto[];
  total!: number;
  page!: number;
  pageSize!: number;
}
