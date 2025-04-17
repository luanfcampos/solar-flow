/**
 * Serviço de versionamento de premissas financeiras.
 * Permite listar versões existentes e publicar uma nova versão (somente admin).
 * Apenas uma versão fica ativa por vez; publicar uma nova desativa a anterior.
 */

import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PublishAssumptionDto } from "./dto/publish-assumption.dto";
import { AuditService } from "./audit.service";

@Injectable()
export class AssumptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Lista todas as versões de premissas (mais recente primeiro).
   */
  async listAssumptions(): Promise<Array<{
    id: string;
    version: string;
    active: boolean;
    costPerWp: number;
    upfrontExtras: number;
    tariffAdjustmentRate: number;
    degradationRate: number;
    discountRate: number;
    omCostPercentage: number;
    analysisYears: number;
    selfConsumptionRatio: number;
    emissionFactor: number;
    createdAt: Date;
  }>> {
    const assumptions = await this.prisma.assumption.findMany({
      orderBy: { createdAt: "desc" },
    });
    return assumptions.map((a) => ({
      id: a.id,
      version: a.version,
      active: a.active,
      costPerWp: Number(a.costPerWp),
      upfrontExtras: Number(a.upfrontExtras),
      tariffAdjustmentRate: Number(a.tariffAdjustmentRate),
      degradationRate: Number(a.degradationRate),
      discountRate: Number(a.discountRate),
      omCostPercentage: Number(a.omCostPercentage),
      analysisYears: a.analysisYears,
      selfConsumptionRatio: Number(a.selfConsumptionRatio),
      emissionFactor: Number(a.emissionFactor),
      createdAt: a.createdAt,
    }));
  }

  /**
   * Retorna a versão de premissas atualmente ativa.
   */
  async getActiveAssumption(): Promise<{
    id: string;
    version: string;
    costPerWp: number;
    upfrontExtras: number;
    tariffAdjustmentRate: number;
    degradationRate: number;
    discountRate: number;
    omCostPercentage: number;
    analysisYears: number;
    selfConsumptionRatio: number;
    emissionFactor: number;
  } | null> {
    const assumption = await this.prisma.assumption.findFirst({
      where: { active: true },
    });
    if (!assumption) {
      return null;
    }
    return {
      id: assumption.id,
      version: assumption.version,
      costPerWp: Number(assumption.costPerWp),
      upfrontExtras: Number(assumption.upfrontExtras),
      tariffAdjustmentRate: Number(assumption.tariffAdjustmentRate),
      degradationRate: Number(assumption.degradationRate),
      discountRate: Number(assumption.discountRate),
      omCostPercentage: Number(assumption.omCostPercentage),
      analysisYears: assumption.analysisYears,
      selfConsumptionRatio: Number(assumption.selfConsumptionRatio),
      emissionFactor: Number(assumption.emissionFactor),
    };
  }

  /**
   * Publica uma nova versão de premissas. Desativa a versão anterior e ativa a
   * nova. Somente admin pode executar.
   *
   * @param dto - Dados da nova versão (campos opcionais usam valores da ativa)
   * @returns Nova versão publicada
   */
  async publishAssumption(
    dto: PublishAssumptionDto,
  ): Promise<{
    id: string;
    version: string;
    active: boolean;
    createdAt: Date;
  }> {
    const active = await this.prisma.assumption.findFirst({
      where: { active: true },
    });
    if (!active) {
      throw new NotFoundException("No active assumption version to base the new version on");
    }

    const version = dto.version ?? (await this.nextVersion());
    if (await this.prisma.assumption.findUnique({ where: { version } })) {
      throw new ConflictException(`Versão "${version}" já existe`);
    }

    // Desativa a versão atual em uma transação e cria a nova ativa.
    const result = await this.prisma.$transaction([
      this.prisma.assumption.update({
        where: { id: active.id },
        data: { active: false },
      }),
      this.prisma.assumption.create({
        data: {
          version,
          active: true,
          costPerWp: dto.costPerWp ?? Number(active.costPerWp),
          upfrontExtras: dto.upfrontExtras ?? Number(active.upfrontExtras),
          tariffAdjustmentRate:
            dto.tariffAdjustmentRate ?? Number(active.tariffAdjustmentRate),
          degradationRate:
            dto.degradationRate ?? Number(active.degradationRate),
          discountRate: dto.discountRate ?? Number(active.discountRate),
          omCostPercentage:
            dto.omCostPercentage ?? Number(active.omCostPercentage),
          analysisYears: dto.analysisYears ?? active.analysisYears,
          selfConsumptionRatio:
            dto.selfConsumptionRatio ?? Number(active.selfConsumptionRatio),
          emissionFactor: dto.emissionFactor ?? Number(active.emissionFactor),
        },
      }),
    ]);

    const newAssumption = result[1];
    await this.audit.logEvent({
      type: "assumption_published",
      actorRole: "admin",
      targetType: "assumption",
      targetId: newAssumption.id,
      summary: `Nova versão de premissas publicada: ${newAssumption.version}`,
    });
    return {
      id: newAssumption.id,
      version: newAssumption.version,
      active: newAssumption.active,
      createdAt: newAssumption.createdAt,
    };
  }

  /** Versão datada; publicações no mesmo dia recebem um sufixo crescente. */
  private async nextVersion(): Promise<string> {
    const base = `v${new Date().toISOString().slice(0, 10).replace(/-/g, ".")}`;
    const taken = new Set(
      (
        await this.prisma.assumption.findMany({
          where: { version: { startsWith: base } },
          select: { version: true },
        })
      ).map((a) => a.version),
    );
    let version = base;
    for (let n = 2; taken.has(version); n++) version = `${base}-${n}`;
    return version;
  }
}
