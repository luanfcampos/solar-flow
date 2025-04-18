/**
 * DTO de consulta de leads para o painel da instaladora.
 * Suporta busca por texto, filtro de status e paginação.
 */

import { IsOptional, IsString, IsIn, IsInt, IsPositive, Max, MaxLength } from "class-validator";
import { Type } from "class-transformer";

export type LeadStatus = "new" | "contacted" | "proposal_sent" | "closed";

export class ListLeadsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string; // busca por nome, e-mail ou telefone

  @IsOptional()
  @IsIn(["new", "contacted", "proposal_sent", "closed"])
  status?: LeadStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  @Max(100)
  pageSize?: number;
}
