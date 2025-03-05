/**
 * Tariffs module.
 * Groups distributors and tariffs providers/controllers.
 */

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { DistributorsController } from "./distributors.controller";
import { DistributorsService } from "./distributors.service";
import { TariffsController } from "./tariffs.controller";
import { TariffsService } from "./tariffs.service";

@Module({
  imports: [PrismaModule],
  controllers: [DistributorsController, TariffsController],
  providers: [DistributorsService, TariffsService],
  exports: [DistributorsService, TariffsService],
})
export class TariffsModule {}
