import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { HealthResponseSchema, type HealthResponse } from "@repo/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";
import type { EnvConfig } from "../config/env.schema.js";

@Injectable()
export class HealthService {
  constructor(
    private readonly config: ConfigService<EnvConfig, true>,
    @InjectPinoLogger(HealthService.name)
    private readonly logger: PinoLogger
  ) {}

  getHealth(correlationId?: string): HealthResponse {
    const service = this.config.get("SERVICE_NAME", { infer: true });

    // PinoLogger automatically attaches reqId / correlationId from AsyncLocalStorage
    this.logger.info("Health check evaluated");

    return HealthResponseSchema.parse({
      status: "ok",
      service,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
      correlationId,
    });
  }
}
