import { createParamDecorator, ExecutionContext } from "@nestjs/common";

/** Usuário autenticado, preenchido pelo JwtAuthGuard. */
export interface StaffUser {
  sub: string;
  role: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffUser =>
    context.switchToHttp().getRequest<{ user: StaffUser }>().user,
);
