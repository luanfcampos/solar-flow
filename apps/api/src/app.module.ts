/**
 * Root application module.
 * Configures global modules: ConfigModule (with validation), HealthModule.
 * Sets up global providers: PinoLogger, ValidationPipe, HttpExceptionFilter.
 */

import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { configuration } from "./config/configuration";
import { validationSchema } from "./config/validation";
import { PinoLogger } from "./logger/pino-logger";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { LeadsModule } from "./leads/leads.module";
import { AuthModule } from "./auth/auth.module";
import { ProposalsModule } from "./proposals/proposals.module";
import { AdminModule } from "./admin/admin.module";
import { AuditModule } from "./admin/audit.module";
import { SimulationsModule } from "./simulations/simulations.module";
import { TariffsModule } from "./tariffs/tariffs.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
      load: [configuration],
      validate: (env) => {
        const schemaKeys = [
          "PORT", "NODE_ENV", "API_URL", "DATABASE_URL", "REDIS_URL",
          "JWT_SECRET", "JWT_EXPIRES_IN", "REFRESH_TOKEN_SECRET",
          "ALLOWED_ORIGINS", "LOG_LEVEL", "AWS_REGION", "AWS_S3_BUCKET",
          "AWS_SES_REGION", "AWS_SES_FROM_EMAIL", "TURNSTILE_SECRET_KEY", "SENTRY_DSN",
        ];
        const filteredEnv: Record<string, string> = {};
        for (const key of schemaKeys) {
          if (env[key] !== undefined) {
            filteredEnv[key] = env[key];
          }
        }
        const { error, value } = validationSchema.validate(filteredEnv, {
          abortEarly: false,
        });
        if (error) {
          throw new Error(`Config validation error: ${error.message}`);
        }
        return value;
      },
    }),
    HealthModule,
    PrismaModule,
    SimulationsModule,
    TariffsModule,
    LeadsModule,
    ProposalsModule,
    AuthModule,
    AdminModule,
    AuditModule,
  ],
  providers: [
    {
      provide: PinoLogger,
      useFactory: (configService: ConfigService) => {
        return new PinoLogger("App", configService);
      },
      inject: [ConfigService],
    },
    { provide: "LOGGER", useExisting: PinoLogger },
  ],
})
export class AppModule {}