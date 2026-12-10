# Day 2 Study Guide — NestJS Core, Node Event Loop, Async Errors & Structured Logging

Simple-English, interview-ready reference built around `apps/api`.

---

## 1. At a Glance (The 30-Second Mental Model)

```text
  HTTP Request (optional x-correlation-id)
        │
        ▼
  Middleware (nestjs-pino: assigns correlationId, starts timer, redacts secrets)
        │
        ▼
  Guards (CanActivate: Auth / API key check — "may you enter?")
        │
        ▼
  Interceptors (before) ──▶ Pipes (ZodValidationPipe: validate & transform input)
        │                         │
        │                         ▼
        │                   Controller -> Service (async business logic)
        │                         │
        ▼                         ▼
  Interceptors (after) ◀──── Exception Filter (catches sync + async errors, logs correlationId)
        │
        ▼
  HTTP Response (JSON + x-correlation-id header)
```

---

## 2. The Node.js Event Loop (How One Thread Handles Thousands of Requests)

Node runs your JavaScript on **one main thread**, while **libuv** offloads slow I/O (network, files, DNS) to the OS or a background thread pool.

### Order of Execution After Each Synchronous Task
1. **Call Stack** runs all synchronous JS until empty.
2. **Microtask Queues** drain completely **between every phase**:
   - `process.nextTick(...)` runs **first** (highest priority — can starve I/O if called recursively!).
   - `Promise.then` / `await` / `queueMicrotask(...)` runs **second**.
3. **libuv Event Loop Phases** (repeat in a circle):
   ```text
     ┌───────────────────────────┐
     │ 1. Timers                 │  setTimeout, setInterval callbacks ready to run
     └─────────────┬─────────────┘
                   ▼
     ┌───────────────────────────┐
     │ 2. Pending Callbacks      │  Deferred OS/TCP error callbacks
     └─────────────┬─────────────┘
                   ▼
     ┌───────────────────────────┐
     │ 3. Idle / Prepare         │  Internal libuv housekeeping
     └─────────────┬─────────────┘
                   ▼
     ┌───────────────────────────┐
     │ 4. Poll                   │  Wait for & run new I/O (HTTP requests, DB reads)
     └─────────────┬─────────────┘
                   ▼
     ┌───────────────────────────┐
     │ 5. Check                  │  setImmediate callbacks
     └─────────────┬─────────────┘
                   ▼
     ┌───────────────────────────┐
     │ 6. Close Callbacks        │  socket.on("close"), cleanup
     └───────────────────────────┘
   ```

### Quick Mental Quiz (Classic Interview Question)
```js
console.log("1: sync");
setTimeout(() => console.log("2: timer"), 0);
setImmediate(() => console.log("3: immediate"));
Promise.resolve().then(() => console.log("4: promise"));
process.nextTick(() => console.log("5: nextTick"));
```
**Output:** `1: sync` -> `5: nextTick` -> `4: promise` -> (`2: timer` & `3: immediate` — inside an I/O callback, `setImmediate` always beats `setTimeout(..., 0)` because Poll goes straight to Check!).

### Golden Rule for NestJS APIs
Never block the main thread with heavy CPU loops (`JSON.parse` on 50MB files, `pbkdf2Sync`, huge regexes). While the stack is busy, **every other user's HTTP request freezes**—use async APIs or Worker Threads for heavy CPU work.

---

## 3. Async Error Flow (Why Errors Get Lost & How NestJS Catches Them)

### Trap 1: `try / catch` Only Catches Synchronous & `await`ed Errors
```ts
// BAD: try/catch finishes BEFORE setTimeout runs — crashes Node with uncaughtException!
try {
  setTimeout(() => { throw new Error("boom"); }, 10);
} catch (err) {
  // Never reached!
}

// GOOD: await a Promise so the rejection resumes inside try/catch (or NestJS router)
await new Promise((resolve) => setTimeout(resolve, 10));
throw new Error("Simulated async failure after timer tick");
```

### How NestJS Catches Errors Safely
- Look at `GET /demo/async-error` in [apps/api/src/demo/demo.controller.ts](./apps/api/src/demo/demo.controller.ts):
  1. The `async` controller method yields to the Timers phase (`setTimeout`) and then throws.
  2. NestJS awaits the returned Promise in its execution context.
  3. Any thrown `HttpException` (e.g., `BadRequestException`, `UnauthorizedException`) or unexpected `Error` flows directly into the global [AllExceptionsFilter](./apps/api/src/common/filters/all-exceptions.filter.ts).
  4. The filter logs the error with `correlationId` (`5xx` as `error`, `4xx` as `warn`) and returns a safe `ApiError` JSON response (never leaking internal stack traces to clients on `500`).

- **Always handle process-level emergencies too**:
  - `app.enableShutdownHooks()` in [apps/api/src/main.ts](./apps/api/src/main.ts) ensures NestJS runs `OnModuleDestroy` / cleanup when `SIGTERM` arrives.
  - At `bootstrap().catch(...)`, exit with code `1` if startup (like `.env` validation) fails.

---

## 4. Mapping Angular Patterns to NestJS

NestJS was heavily inspired by Angular's architecture—if you know Angular, NestJS feels immediately familiar, just running on HTTP requests instead of browser DOM components.

| Concept | Angular (Frontend) | NestJS (Backend) | Example in `apps/api` |
| --- | --- | --- | --- |
| **Modules** | `@NgModule({ imports, declarations, providers })` | `@Module({ imports, controllers, providers, exports })` | [app.module.ts](./apps/api/src/app.module.ts), [health.module.ts](./apps/api/src/health/health.module.ts) |
| **DI Container** | `@Injectable()` + constructor injection (`providedIn: 'root'`) | `@Injectable()` + constructor injection (app-wide or module-scoped via `exports`) | [health.service.ts](./apps/api/src/health/health.service.ts) |
| **Async / Factory DI** | `useFactory`, `deps`, `InjectionToken` | `useFactory`, `inject: [ConfigService]`, `useClass`, `APP_FILTER` | `LoggerModule.forRootAsync(...)` in `app.module.ts` |
| **Entry Handler** | `@Component` (template + UI events) | `@Controller` (`@Get`, `@Post` routes) | [health.controller.ts](./apps/api/src/health/health.controller.ts) |
| **Pipes** | `PipeTransform` — formats values in HTML templates (`date`, `currency`) | `PipeTransform` — **validates & transforms** incoming `@Body()`/`@Param()`/`@Query()` before the handler runs | [zod-validation.pipe.ts](./apps/api/src/common/pipes/zod-validation.pipe.ts) |
| **Guards** | `CanActivate` — decides if user can navigate to a route | `CanActivate` (`ExecutionContext`) — decides if HTTP request is authorized before Pipes/Handler | [api-key.guard.ts](./apps/api/src/common/guards/api-key.guard.ts) |
| **Middleware** | `HttpInterceptor` (client-side outgoing HTTP) | Express/Fastify `NestMiddleware` — runs **first**, before Guards (logging, correlation IDs) | `pino-http` in `LoggerModule` |
| **Error Boundary** | `ErrorHandler` / `HttpInterceptor` `catchError` | `@Catch()` `ExceptionFilter` — runs last when anything throws | [all-exceptions.filter.ts](./apps/api/src/common/filters/all-exceptions.filter.ts) |

### NestJS Request Lifecycle Order (Memorize for Interviews!)
1. **Incoming Request**
2. **Middleware** (globally bound, then module-bound)
3. **Guards** (`Global` -> `Controller` -> `Route`)
4. **Interceptors (pre-controller)** (`Global` -> `Controller` -> `Route`)
5. **Pipes** (`Global` -> `Controller` -> `Route` -> `Route parameter`)
6. **Controller Route Handler** -> **Service**
7. **Interceptors (post-controller)** (unwinds in reverse order)
8. **Exception Filters** (`Route` -> `Controller` -> `Global`) — triggered if *anything* in steps 3–7 throws!
9. **HTTP Response**

> **Why does Guard run BEFORE Pipe?** You should reject unauthenticated callers (`401`) *before* spending CPU parsing/validating large request payloads (`400`)!

---

## 5. Inside `apps/api`: Config, Structured Logging, Correlation IDs & `/health`

### A. Zod-Validated `.env` Config ([env.schema.ts](./apps/api/src/config/env.schema.ts))
- `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` runs `EnvSchema.safeParse(rawEnv)` **at boot time**.
- Coerces strings like `PORT="3003"` to numbers (`z.coerce.number()`), applies defaults, and **crashes immediately with clear field errors** if any required env var is invalid (fail-fast!).
- Anywhere in the app, `ConfigService<EnvConfig, true>` gives type-safe `config.get("PORT", { infer: true })`.

### B. `nestjs-pino` Structured Logging & Correlation IDs ([app.module.ts](./apps/api/src/app.module.ts))
Why structured JSON logs instead of `console.log("User error")`?
- Log tools (Datadog, CloudWatch, ELK, Grafana Loki) can **filter and alert** on JSON fields like `level`, `statusCode`, `responseTime`, and `correlationId`.
- **Correlation IDs**:
  1. `genReqId(req, res)` checks for an incoming `x-correlation-id` header (useful when a frontend or API gateway already started a trace).
  2. If missing, it generates `randomUUID()`.
  3. It sets `x-correlation-id` on the HTTP response header AND stores `req.id`.
  4. `nestjs-pino` uses Node's `AsyncLocalStorage` under the hood, so every `this.logger.info(...)` inside `HealthService` or `DemoController` **automatically includes `"correlationId"`** without passing `req` into your services!
- **Secret Redaction**: `redact: ["req.headers.authorization", "req.headers.x-api-key"]` ensures secrets print as `"[Redacted]"` in logs.

### C. `GET /health` ([health.controller.ts](./apps/api/src/health/health.controller.ts))
- Reuses `HealthResponseSchema` from `@repo/contracts` (`packages/contracts/src/health.ts`) so both the API and any frontend/monitoring client share the exact same schema.

---

## 6. Try the Endpoints Yourself

From `d:\Prep`:

```powershell
# 1. Build all packages (contracts + backend + frontend + api)
pnpm.cmd build

# 2. Start NestJS API (default port 3003)
pnpm.cmd dev:api
```

In another terminal (using PowerShell `curl.exe` or Node):
```powershell
# Health check with custom correlation ID
curl.exe -i -H "x-correlation-id: trace-001" http://localhost:3003/health

# Validated POST via ZodValidationPipe (201)
curl.exe -i -X POST http://localhost:3003/demo/users -H "Content-Type: application/json" -d "{\"name\":\"Ada\",\"email\":\"ada@example.com\"}"

# Invalid POST via ZodValidationPipe (400 with field issues + correlationId)
curl.exe -i -X POST http://localhost:3003/demo/users -H "Content-Type: application/json" -d "{\"name\":\"A\",\"email\":\"bad\"}"

# Protected route via ApiKeyGuard (401 without header, 200 with header)
curl.exe -i http://localhost:3003/demo/protected
curl.exe -i -H "x-api-key: dev-secret-key" http://localhost:3003/demo/protected

# Async error flow into AllExceptionsFilter (500 with correlationId)
curl.exe -i http://localhost:3003/demo/async-error

# Fail-fast env validation test (exits immediately with clear error)
$env:PORT="abc"; node apps/api/dist/main.js
```

---

## 7. Rapid-Fire Interview Q&A

**Q1. What is the difference between `process.nextTick`, `Promise.then`, and `setImmediate`?**
> `process.nextTick` and `Promise.then` are **microtasks** that drain completely before the event loop moves to the next phase (`nextTick` runs before `Promise.then`). `setImmediate` runs in the **Check** phase of the libuv loop, after the Poll (I/O) phase.

**Q2. Why do Guards run before Pipes in NestJS?**
> Guards enforce authentication/authorization (`401`/`403`) before Pipes spend resources parsing, coercing, and validating request bodies (`400`).

**Q3. How is a NestJS Pipe different from an Angular Pipe?**
> Angular Pipes transform values for UI display in templates (`{{ price | currency }}`). NestJS Pipes transform and validate incoming controller arguments (`@Body`, `@Param`, `@Query`) before the route handler runs.

**Q4. Why validate `.env` with Zod at startup instead of reading `process.env.PORT` everywhere?**
> `process.env` values are always `string | undefined`. Validating once at startup with Zod fails fast with clear error messages before serving traffic, coerces types (`PORT` to `number`), and exposes a typed `ConfigService`.

**Q5. How does `nestjs-pino` attach `correlationId` to logs inside a Service without passing `req`?**
> `pino-http` binds a per-request child logger (with `req.id` / `correlationId`) into Node's `AsyncLocalStorage`, and `PinoLogger` reads from that async context automatically across `await` boundaries.

**Q6. What happens in `tsconfig.json` when using NestJS DI with `"verbatimModuleSyntax": true`?**
> NestJS uses `emitDecoratorMetadata` to emit runtime constructor parameter types (`design:paramtypes`). Classes injected in constructors (like `HealthService` or `ConfigService`) must use normal value imports (`import { HealthService }`), while interfaces/types only used for static checking use `import type` (or `type ...`).
