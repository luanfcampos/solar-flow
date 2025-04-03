/**
 * Guard de autorização por papel.
 * Permite o acesso apenas quando o papel do usuário (req.user.role) está na
 * lista de roles permitidos. Usado em rotas admin (admin) e vendas (sales, admin).
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.get<string[]>("roles", context.getHandler());
    if (!roles) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { role?: string } | undefined;
    const role = user?.role;
    if (!role || !roles.includes(role)) {
      throw new ForbiddenException("Acesso negado: papel insuficiente");
    }
    return true;
  }
}
