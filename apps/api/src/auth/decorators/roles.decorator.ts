/**
 * Decorator de roles para o NestJS.
 * Marca o handler com os papéis permitidos, lidos pelo RolesGuard.
 */

import { SetMetadata } from "@nestjs/common";

export const Roles = (...roles: string[]) => SetMetadata("roles", roles);
