// Must be imported first so emitDecoratorMetadata works for NestJS DI
import "reflect-metadata";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import type { EnvConfig } from "./config/env.schema.js";

async function bootstrap(): Promise<void> {
  // bufferLogs holds early startup logs until nestjs-pino attaches
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(Logger);
  app.useLogger(logger);
  // Triggers OnModuleDestroy / graceful cleanup on SIGTERM/SIGINT
  app.enableShutdownHooks();

  const config = app.get(ConfigService<EnvConfig, true>);
  const port = config.get("PORT", { infer: true });

  await app.listen(port);
  logger.log(`NestJS API listening on http://localhost:${port}`, "Bootstrap");
}

bootstrap().catch((err: unknown) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
