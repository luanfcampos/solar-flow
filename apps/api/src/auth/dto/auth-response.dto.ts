/**
 * DTO de resposta de autenticação.
 * Expõe access token (curto prazo) e refresh token (cookie httpOnly).
 */

export class AuthResponseDto {
  accessToken!: string;
  expiresIn!: string;
}
