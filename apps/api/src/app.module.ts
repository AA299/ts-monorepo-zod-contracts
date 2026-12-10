import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { randomUUID } from "node:crypto";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter.js";
import { DemoController } from "./demo/demo.controller.js";
import { validateEnv, type EnvConfig } from "./config/env.schema.js";
import { HealthModule } from "./health/health.module.js";

@Module({
  imports: [
    // Global config module: validates .env/process.env once at boot with Zod
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: [".env", "apps/api/.env"],
    }),
    // Async factory DI (like Angular useFactory + deps) injects validated ConfigService
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvConfig, true>) => {
        const serviceName = config.get("SERVICE_NAME", { infer: true });
        const level = config.get("LOG_LEVEL", { infer: true });

        return {
          pinoHttp: {
            level,
            // Never leak credentials into structured logs
            redact: ["req.headers.authorization", "req.headers.x-api-key"],
            // Reuse incoming x-correlation-id or mint a UUID and echo it back
            genReqId(req, res) {
              const incoming = req.headers["x-correlation-id"];
              const id =
                typeof incoming === "string" && incoming.trim().length > 0
                  ? incoming.trim()
                  : randomUUID();
              req.headers["x-correlation-id"] = id;
              res.setHeader("x-correlation-id", id);
              return id;
            },
            customProps(req) {
              return {
                service: serviceName,
                correlationId: req.id,
              };
            },
          },
        };
      },
    }),
    HealthModule,
  ],
  controllers: [DemoController],
  providers: [
    // Register global exception filter via DI so it can inject HttpAdapterHost & PinoLogger
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule {}
