/**
 * DTO de login do usuário da instaladora.
 * Valida email e senha para emissão de access token e refresh token.
 */

import { IsEmail, IsString, MinLength } from "class-validator";

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}
