/**
 * DTO for listing distributors.
 * Query parameters for filtering by UF.
 */

import {
  IsOptional,
  IsString,
  Matches,
} from "class-validator";

export class DistributorQueryDto {
  /** Filter distributors by state abbreviation (UF), e.g. "MG" */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/, {
    message: "UF must be a two-letter uppercase state code (e.g., MG)",
  })
  uf?: string;
}

/**
 * Public distributor representation.
 * Exposes only safe fields: id, codeANEEL, name and UF.
 * No private or administrative data.
 */

export class DistributorDto {
  id!: string;
  codeANEEL!: string;
  name!: string;
  uf!: string;
}
