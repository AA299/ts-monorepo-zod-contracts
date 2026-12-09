import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import {
  CreateUserSchema,
  UserSchema,
  type ApiError,
  type User,
} from "@repo/contracts";

const PORT = Number(process.env.PORT ?? 3001);
const users: User[] = [];

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/users") {
    return sendJson(res, 200, users);
  }

  if (req.method === "POST" && req.url === "/users") {
    let rawBody: unknown;
    try {
      rawBody = await readJsonBody(req);
    } catch {
      const err: ApiError = { error: "Invalid JSON body" };
      return sendJson(res, 400, err);
    }

    // Validate incoming payload against the shared contract
    const parsed = CreateUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const err: ApiError = {
        error: "Validation failed",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join(".") || "body",
          message: issue.message,
        })),
      };
      return sendJson(res, 400, err);
    }

    const newUser = UserSchema.parse({
      ...parsed.data,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    });
    users.push(newUser);
    return sendJson(res, 201, newUser);
  }

  sendJson(res, 404, { error: "Not found" } satisfies ApiError);
});

server.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});
