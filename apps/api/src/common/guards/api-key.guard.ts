import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { IncomingMessage } from "node:http";
import type { EnvConfig } from "../../config/env.schema.js";

/**
 * NestJS Guard (analogous to Angular's CanActivate route guard):
 * Runs after Middleware and before Interceptors/Pipes to authorize the request.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<IncomingMessage>();
    const providedKey = req.headers["x-api-key"];
    const expectedKey = this.config.get("API_KEY", { infer: true });

    if (typeof providedKey !== "string" || providedKey !== expectedKey) {
      throw new UnauthorizedException("Missing or invalid x-api-key header");
    }
    return true;
  }
}
