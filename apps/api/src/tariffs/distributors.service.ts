/**
 * Distributors service.
 * Queries the distributors table with optional UF filter.
 * Returns only public, safe fields.
 */

import { Injectable, NotFoundException } from "@nestjs/common";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- PrismaService is injected at runtime by NestJS DI
import { PrismaService } from "../prisma/prisma.service";
import type { DistributorDto } from "./dto/distributor.dto";

type DistributorPublic = {
  id: string;
  codeANEEL: string;
  name: string;
  uf: string;
};

@Injectable()
export class DistributorsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists distributors, optionally filtered by UF.
   * @param uf - State abbreviation (e.g., "MG")
   */
  async findAll(uf?: string): Promise<DistributorDto[]> {
    const where = uf ? { uf } : {};
    const distributors = await this.prisma.distributor.findMany({
      where,
      orderBy: [{ uf: "asc" }, { name: "asc" }],
      select: {
        id: true,
        codeANEEL: true,
        name: true,
        uf: true,
      },
    });

    return distributors.map((d) => this.toDto(d));
  }

  /**
   * Finds a single distributor by ID.
   * @param id - Distributor UUID
   */
  async findOne(id: string): Promise<DistributorDto> {
    const distributor = await this.prisma.distributor.findUnique({
      where: { id },
      select: {
        id: true,
        codeANEEL: true,
        name: true,
        uf: true,
      },
    });

    if (!distributor) {
      throw new NotFoundException(`Distributor with id "${id}" not found`);
    }

    return this.toDto(distributor);
  }

  private toDto(distributor: DistributorPublic): DistributorDto {
    return {
      id: distributor.id,
      codeANEEL: distributor.codeANEEL,
      name: distributor.name,
      uf: distributor.uf,
    };
  }
}
