import {
  ApiErrorSchema,
  CreateUserSchema,
  UserSchema,
  type CreateUserInput,
  type User,
} from "@repo/contracts";

const API_URL = process.env.API_URL ?? "http://localhost:3001";

async function createUser(input: CreateUserInput): Promise<User> {
  // 1. Pre-validate on the frontend before making a network request
  const localCheck = CreateUserSchema.safeParse(input);
  if (!localCheck.success) {
    throw new Error(
      `Client validation failed: ${localCheck.error.issues.map((i) => i.message).join(", ")}`
    );
  }

  // 2. Send validated input to backend
  const response = await fetch(`${API_URL}/users`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(localCheck.data),
  });

  const json: unknown = await response.json();

  // 3. Validate error or success response against shared contract
  if (!response.ok) {
    const apiError = ApiErrorSchema.parse(json);
    throw new Error(`API ${response.status}: ${apiError.error}`);
  }

  return UserSchema.parse(json);
}

async function main(): Promise<void> {
  console.log("1) Testing client-side validation with invalid email...");
  try {
    await createUser({ name: "Ada", email: "not-an-email" });
  } catch (err) {
    console.log("   Caught locally:", (err as Error).message);
  }

  console.log("2) Sending valid user to backend...");
  const created = await createUser({ name: "Ada Lovelace", email: "ada@example.com" });
  console.log("   Created user (verified with UserSchema):", created);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
