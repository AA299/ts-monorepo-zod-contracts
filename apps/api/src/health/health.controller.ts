import { Controller, Get, Req } from "@nestjs/common";
import type { HealthResponse } from "@repo/contracts";
import type { IncomingMessage } from "node:http";
import { HealthService } from "./health.service.js";

@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(
    @Req() req: IncomingMessage & { id?: string }
  ): HealthResponse {
    const correlationId =
      typeof req.id === "string"
        ? req.id
        : typeof req.headers["x-correlation-id"] === "string"
          ? req.headers["x-correlation-id"]
          : undefined;

    return this.healthService.getHealth(correlationId);
  }
}
