import { z } from "zod";

/**
 * Shared contract for GET /health responses across services and clients.
 */
export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.string().datetime(),
  correlationId: z.string().optional(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
