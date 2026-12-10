import { z } from "zod";

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3003),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  SERVICE_NAME: z.string().trim().min(1).default("prep-api"),
  API_KEY: z.string().trim().min(1).default("dev-secret-key"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;

/**
 * Validates process.env at NestJS startup. Fails fast before the HTTP server binds.
 */
export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}
