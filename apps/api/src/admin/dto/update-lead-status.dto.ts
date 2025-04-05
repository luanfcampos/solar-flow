/**
 * DTO de atualização de status de lead.
 * Usado pelo painel da instaladora para mudar o status de um lead.
 */

import { IsString, IsIn } from "class-validator";

export type LeadStatus = "new" | "contacted" | "proposal_sent" | "closed";

export class UpdateLeadStatusDto {
  @IsString()
  @IsIn(["new", "contacted", "proposal_sent", "closed"])
  status!: LeadStatus;
}
