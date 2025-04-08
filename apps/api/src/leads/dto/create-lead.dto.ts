/**
 * DTO de entrada para criação de lead (pedido de proposta).
 * O consentimento explícito é obrigatório e a versão da política de privacidade
 * deve ser informada; o link da política acompanha o formulário no frontend.
 */

import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from "class-validator";

export class CreateLeadDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  phone!: string;

  /** Consentimento explícito do titular para tratamento de dados (LGPD). Deve ser true. */
  @IsBoolean()
  @IsIn([true])
  consent!: true;

  @IsString()
  @MinLength(1)
  consentVersion!: string;

  /** ID público da simulação de origem (opcional). Vincula a proposta aos cálculos. */
  @IsOptional()
  @IsString()
  simulationId?: string;

  /** Token do Cloudflare Turnstile (validado no backend em produção). */
  @IsOptional()
  @IsString()
  turnstileToken?: string;
}
