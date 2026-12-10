import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  UsePipes,
} from "@nestjs/common";
import { CreateUserSchema, type CreateUserPayload } from "@repo/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";
import { ApiKeyGuard } from "../common/guards/api-key.guard.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";

/**
 * Small learning controller showing how NestJS lifecycle pieces fit together:
 * Middleware (Pino/CorrelationId) -> Guard -> Pipe -> Handler -> ExceptionFilter.
 */
@Controller("demo")
export class DemoController {
  constructor(
    @InjectPinoLogger(DemoController.name)
    private readonly logger: PinoLogger
  ) {}

  @Post("users")
  @UsePipes(new ZodValidationPipe(CreateUserSchema))
  validateUser(@Body() payload: CreateUserPayload): {
    accepted: true;
    user: CreateUserPayload;
  } {
    this.logger.info({ email: payload.email }, "Validated user payload via Pipe");
    return { accepted: true, user: payload };
  }

  @Get("protected")
  @UseGuards(ApiKeyGuard)
  getProtected(): { message: string } {
    return { message: "Authorized via ApiKeyGuard" };
  }

  @Get("async-error")
  async triggerAsyncError(): Promise<never> {
    // Yield to timers phase, then reject inside async/await so ExceptionFilter catches it
    await new Promise((resolve) => setTimeout(resolve, 10));
    throw new Error("Simulated async failure after timer tick");
  }
}
