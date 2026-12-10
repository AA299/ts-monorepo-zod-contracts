import { z } from "zod";

/**
 * Schema for creating a user (shared between frontend form & backend API).
 */
export const CreateUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Invalid email address"),
  role: z.enum(["member", "admin"]).default("member"),
});

/**
 * Schema for a persisted user returned by the backend.
 */
export const UserSchema = CreateUserSchema.extend({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
});

/**
 * Standard API error response contract.
 */
export const ApiErrorSchema = z.object({
  error: z.string(),
  correlationId: z.string().optional(),
  issues: z
    .array(
      z.object({
        path: z.string(),
        message: z.string(),
      })
    )
    .optional(),
});

// Inferred TypeScript types derived directly from the Zod schemas
export type CreateUserInput = z.input<typeof CreateUserSchema>;
export type CreateUserPayload = z.output<typeof CreateUserSchema>;
export type User = z.infer<typeof UserSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
