/**
 * Application bootstrap.
 * Creates the NestJS application with Express adapter,
 * applies global pipes, filters, and logger,
 * sets up Swagger OpenAPI documentation,
 * and starts listening on the configured port.
 */

import "./instrument";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { PinoLogger } from "./logger/pino-logger";
import { requestContext } from "./logger/request-context";
import { HttpExceptionFilter } from "./common/exceptions/http-exception.filter";
import { requireProxySecret } from "./common/proxy-secret";
import { configuration } from "./config/configuration";
import { PrismaService } from "./prisma/prisma.service";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(),
    {
      logger: false, // Disable default logger; use PinoLogger
    },
  );

  // ConfigModule has already loaded and validated the environment
  const config = configuration();

  // Prisma service lifecycle and shutdown hooks
  const prismaService = app.get(PrismaService);
  prismaService.enableShutdownHooks(app);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      disableErrorMessages: config.nodeEnv === "production",
    }),
  );

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Use PinoLogger as the application logger
  const pinoLogger = app.get(PinoLogger);
  app.useLogger(pinoLogger as unknown as Parameters<typeof app.useLogger>[0]);

  app.use(requestContext((message) => pinoLogger.log(message, "Http")));

  if (config.proxySecret) app.use(requireProxySecret(config.proxySecret));

  // CORS
  app.enableCors({
    origin: config.allowedOrigins,
    credentials: true,
  });

  // Security headers
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops);
  app.use((_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  // Global prefix
  app.setGlobalPrefix("v1");

  // Swagger OpenAPI documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle("SolarFlow API")
    .setDescription(
      "Simulador fotovoltaico brasileiro para consumidores residenciais e pequenos comércios do grupo B. Estimativa educacional - não promete economia, retorno garantido ou precisão de fatura.",
    )
    .setVersion("1.0.0")
    .setContact(
      "SolarFlow",
      "https://solar-flow.example.com",
      "contato@solar-flow.example.com",
    )
    .addTag("simulations", "Simulações fotovoltaicas")
    .addTag("tariffs", "Tarifas de energia")
    .addTag("irradiance", "Dados de irradiação solar")
    .addTag("leads", "Leads e propostas")
    .addTag("auth", "Autenticação")
    .addTag("admin", "Painel da instaladora")
    .addTag("health", "Health check")
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = config.port;
  await app.listen(port, config.host);

  pinoLogger.log(`SolarFlow API rodando na porta ${port}`, "Bootstrap");
  pinoLogger.log(`Ambiente: ${config.nodeEnv}`, "Bootstrap");
  pinoLogger.log(
    `Documentação Swagger: http://localhost:${port}/docs`,
    "Bootstrap",
  );
}

bootstrap().catch((err: unknown) => {
  console.error("Falha ao iniciar a aplicação:", err);
  process.exit(1);
});