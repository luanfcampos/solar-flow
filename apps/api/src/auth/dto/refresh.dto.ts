/**
 * DTO de rotação de refresh token.
 * Recebe o refresh token atual para emitir um novo par de tokens.
 */

import { IsString } from "class-validator";

export class RefreshDto {
  @IsString()
  refreshToken!: string;
}
