# Monorepo, pnpm, Node ESM, tsconfig Project Refs & Zod — Complete Study Guide

Simple-English, interview-ready reference built around this repository.

---

## 1. At a Glance (The 30-Second Mental Model)

```text
  packages/contracts (@repo/contracts)
  ┌────────────────────────────────────────┐
  │  Zod schemas (runtime rules)           │
  │  + z.infer / z.input / z.output types  │
  └───────────────┬───────────────┬────────┘
                  │ workspace:*   │ workspace:*
        ┌─────────▼──────┐  ┌─────▼──────────┐
        │  apps/backend  │  │  apps/frontend │
        │  node:http API │  │  fetch client  │
        └────────────────┘  └────────────────┘
```

- **Monorepo**: Multiple related projects (backend, frontend, shared libraries) living in **one Git repository**.
- **pnpm Workspaces**: Links local packages together (`workspace:*`) without publishing to npm, while keeping `node_modules` fast and strict.
- **Node ESM + `tsconfig` Project References**: Lets TypeScript compile packages **in order** (`contracts` -> `backend` & `frontend`) using real Node.js ES Modules (`import`/`export`).
- **Shared Zod Contracts**: Write data validation rules **once** in `packages/contracts`. Both frontend and backend get **TypeScript autocomplete/type-checking** AND **runtime JSON validation** from that one schema.

---

## 2. Monorepos & pnpm Workspaces

### What is a Monorepo?
| Approach | What it means | Best for |
| --- | --- | --- |
| **Monolith** | One big app in one codebase, deployed together | Small early-stage apps |
| **Polyrepo** | Separate Git repo per service/package | Huge independent orgs with strict team boundaries |
| **Monorepo** | Multiple independent apps/packages in **one** Git repo | Full-stack apps sharing types, schemas, UI, or config |

**Why teams love monorepos:**
1. **Atomic changes**: Update an API schema in `packages/contracts`, backend, and frontend in **one Pull Request**.
2. **Instant code sharing**: No publishing private npm packages every time you rename a field.
3. **Consistent tooling**: One `tsconfig.base.json`, one linter, one CI pipeline.

**Trade-offs (good to mention in interviews):**
- CI must be smart (only rebuild/test affected packages as the repo grows).
- Without clear package boundaries, teams can accidentally import internal files across apps (solved by `package.json` `exports` + pnpm strictness).

---

### How `pnpm` Works (and Why It Beats `npm` / Classic `yarn`)

1. **Content-Addressable Global Store + Hard Links**
   - `npm` copies packages into every project's `node_modules`.
   - `pnpm` stores each package version **once** in a global store on your disk (`~/.pnpm-store`) and **hard-links** files into `node_modules`.
   - Result: Much faster installs and way less disk space across multiple projects.

2. **Strict `node_modules` (No "Phantom Dependencies")**
   - With `npm` hoisting, if `package-A` depends on `lodash`, `npm` often hoists `lodash` to the root `node_modules/`. Your code can `import "lodash"` even though `lodash` is **not** in your `package.json`. When `package-A` removes `lodash` later, your app crashes in production!
   - `pnpm` creates a **non-flat** `node_modules` using symlinks: each package can **only** import dependencies explicitly declared in its own `package.json`.
   - Example in this repo: `zod` is only in `packages/contracts/package.json`, not in `apps/backend/package.json`.

---

### Key Workspace Files in This Repo

1. **[pnpm-workspace.yaml](./pnpm-workspace.yaml)**
   ```yaml
   packages:
     - "packages/*"
     - "apps/*"
   ```
   Tells `pnpm` where workspace packages live.

2. **`workspace:*` protocol** (in `apps/backend/package.json` & `apps/frontend/package.json`)
   ```json
   "dependencies": {
     "@repo/contracts": "workspace:*"
   }
   ```
   - Locally: `pnpm` links directly to `packages/contracts` via a symlink.
   - If you ever publish to npm: `pnpm publish` automatically replaces `workspace:*` with the real version (e.g. `^0.1.0`).

3. **Essential `pnpm` workspace commands**
   - `pnpm install` — installs all dependencies and links local workspace packages.
   - `pnpm --filter @repo/backend start` — runs a script in one specific package.
   - `pnpm -r build` — runs `build` recursively across all packages in topological (dependency) order.

---

## 3. Node 26 LTS Native ESM & `tsconfig` Project References

### Why Native ESM (`"type": "module"`)?
JavaScript historically had two module systems:
- **CommonJS (CJS)**: `require(...)` / `module.exports` (older Node default, synchronous).
- **ECMAScript Modules (ESM)**: `import ... from ...` / `export` (official JS standard, async-capable, supports top-level `await`, matches browsers, better tree-shaking).

Setting `"type": "module"` in `package.json` tells Node 26 to treat all `.js` files in that package as **native ESM**.

---

### Why `module: "NodeNext"` Requires `.js` in TypeScript Imports
Look at [packages/contracts/src/index.ts](./packages/contracts/src/index.ts):
```ts
export { CreateUserSchema, UserSchema } from "./user.js";
```
Wait—why `./user.js` when the source file is `user.ts`?!

- TypeScript **does not rewrite import strings** when emitting JS.
- At runtime, Node 26 ESM looks for an exact file extension on disk (`dist/user.js`). Writing `from "./user"` throws `ERR_MODULE_NOT_FOUND` in Node ESM!
- `"module": "NodeNext"` + `"moduleResolution": "NodeNext"` in [tsconfig.base.json](./tsconfig.base.json) tells TypeScript:
  1. Resolve `./user.js` to `./user.ts` while type-checking.
  2. Enforce real Node ESM rules (like requiring extensions on relative imports and respecting `package.json` `"exports"`).

---

### Package `"exports"` Map (Clean Boundaries)
Look at [packages/contracts/package.json](./packages/contracts/package.json):
```json
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "default": "./dist/index.js"
  }
}
```
- **Encapsulation**: Consumers can only `import ... from "@repo/contracts"`. Trying to bypass the public API with `@repo/contracts/src/user` is blocked by Node.
- **Order matters**: `"types"` **must** come before `"default"` so TypeScript reads `.d.ts` type definitions first while Node reads `"default"` (`.js`).

---

### How `tsconfig` Project References (`tsc -b`) Work

In a monorepo, running plain `tsc` in each folder gets slow and messy. **Project References** let TypeScript understand the dependency graph.

1. **Shared base config ([tsconfig.base.json](./tsconfig.base.json)):**
   - `"composite": true` — Required for any referenced project; tells TS to track build info (`.tsbuildinfo`) and enforce `include`/`files` boundaries.
   - `"declaration": true` — Generates `.d.ts` files so downstream apps type-check against the compiled API without re-parsing all dependency source code.
   - `"declarationMap": true` — Generates `.d.ts.map` so VS Code "Go to Definition" jumps to the original `.ts` source file instead of `.d.ts`.
   - `"verbatimModuleSyntax": true` — Forces explicit `import type { User }` / `type User` so TypeScript cleanly strips type-only imports in ESM output.

2. **Downstream references (e.g. [apps/backend/tsconfig.json](./apps/backend/tsconfig.json)):**
   ```json
   {
     "extends": "../../tsconfig.base.json",
     "compilerOptions": { "rootDir": "./src", "outDir": "./dist" },
     "include": ["src"],
     "references": [{ "path": "../../packages/contracts" }]
   }
   ```

3. **Root solution config ([tsconfig.json](./tsconfig.json)):**
   ```json
   {
     "files": [],
     "references": [
       { "path": "./packages/contracts" },
       { "path": "./apps/backend" },
       { "path": "./apps/frontend" }
     ]
   }
   ```
   - `"files": []` means the root itself compiles no code—it only orchestrates references.
   - Running `tsc -b` (`pnpm build`):
     1. Builds `packages/contracts` first.
     2. Then builds `apps/backend` and `apps/frontend`.
     3. Skips unchanged projects on future runs (incremental builds via `.tsbuildinfo`).

---

## 4. Sharing Zod Contracts (Backend <-> Frontend)

### The Problem Zod Solves
**TypeScript types vanish at runtime.**
```ts
// Plain TS interface — ZERO runtime protection!
interface CreateUser { name: string; email: string; }
```
When JSON arrives over HTTP (`req.body` or `await res.json()`), its real runtime type is `unknown`. A plain `as CreateUser` cast just lies to the compiler—if a client sends `{ email: 123 }` or extra unexpected fields, TypeScript cannot catch it at runtime.

**Zod** solves both problems from **one definition**:
- **Runtime parser**: Validates unknown JSON, trims strings, applies defaults, and returns clear field-level errors.
- **Compile-time types**: Automatically derives TypeScript types from the schema.

---

### Core Zod Patterns Used in This Repo

Look at [packages/contracts/src/user.ts](./packages/contracts/src/user.ts):

```ts
export const CreateUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Invalid email address"),
  role: z.enum(["member", "admin"]).default("member"),
});

export type CreateUserInput = z.input<typeof CreateUserSchema>;
export type CreateUserPayload = z.output<typeof CreateUserSchema>;
export type User = z.infer<typeof UserSchema>;
```

#### Key Patterns to Know:
1. **`parse()` vs `safeParse()`**:
   - `Schema.parse(data)` **throws** a `ZodError` if invalid. Good when invalid data is an unexpected bug (like validating a server response in `client.ts`).
   - `Schema.safeParse(data)` **returns `{ success: true, data }` or `{ success: false, error }`** without throwing. Good for user input / HTTP request bodies (`server.ts` returns HTTP `400` with `parsed.error.issues`).

2. **`z.input` vs `z.output` (and `z.infer`)** — *Classic interview detail!*:
   - Because `role` has `.default("member")`:
     - **Before parsing (`z.input`)**: `role` is **optional** (`"member" | "admin" | undefined`) — this is what the frontend caller passes to `createUser({ name, email })`.
     - **After parsing (`z.output` / `z.infer`)**: `role` is **required** (`"member" | "admin"`) because Zod filled in `"member"`.

3. **Schema composition (`.extend()`)**:
   - `UserSchema = CreateUserSchema.extend({ id: z.string().uuid(), createdAt: z.string().datetime() })` reuses validation rules without duplicating `name`, `email`, and `role`.

4. **End-to-End Contract Flow**:
   - **Frontend (`apps/frontend/src/client.ts`)**:
     1. Pre-validates form/input with `CreateUserSchema.safeParse(input)` before even making a network call.
     2. Sends JSON to `POST /users`.
     3. Validates the response with `UserSchema.parse(json)` (or `ApiErrorSchema.parse(json)` on error).
   - **Backend (`apps/backend/src/server.ts`)**:
     1. Reads raw request JSON as `unknown`.
     2. Validates with `CreateUserSchema.safeParse(rawBody)`.
     3. Returns `400` with structured `ApiError` issues on failure, or `201` with a `UserSchema`-validated user on success.

---

### When to Choose Zod Contracts vs Alternatives

| Option | Best When |
| --- | --- |
| **Shared Zod Package** (this repo) | TypeScript backend + TypeScript frontend in a monorepo |
| **tRPC** | Same TS monorepo, and you also want auto-generated typed RPC client procedures on top of Zod |
| **OpenAPI / Swagger** | Polyglot teams (e.g., Go/Python backend + TS frontend) or public third-party APIs |
| **Plain TS interfaces** | Internal function calls only—never trust them alone at network/file boundaries |

---

## 5. Rapid-Fire Interview Q&A Cheat Sheet

**Q1. What is a phantom dependency, and how does `pnpm` prevent it?**
> A phantom dependency is a package your code imports because it was hoisted into root `node_modules` by `npm`/`yarn`, even though it isn't listed in your `package.json`. `pnpm` uses a symlinked, non-flat `node_modules` structure so a package can only resolve dependencies declared in its own `package.json`.

**Q2. How does `workspace:*` work in `pnpm`?**
> It tells `pnpm` to always link to the local workspace package during development instead of downloading from npm. During `pnpm publish`, `pnpm` rewrites `workspace:*` to the actual resolved semver version.

**Q3. Why do we write `.js` extensions when importing `.ts` files under `"module": "NodeNext"`?**
> TypeScript does not rewrite module specifiers in emitted JavaScript. Node.js native ESM requires explicit file extensions on relative imports at runtime, so writing `./user.js` lets TypeScript map it to `./user.ts` during compilation and ensures the emitted `dist/index.js` runs directly in Node.

**Q4. Why run `tsc -b` instead of `tsc` in a monorepo?**
> `tsc -b` (Build mode) reads `references` in `tsconfig.json`, builds upstream packages first in topological order, and skips unchanged projects using `.tsbuildinfo` incremental caches. Plain `tsc` only compiles a single project and ignores upstream build order.

**Q5. What do `composite: true` and `declarationMap: true` do?**
> `composite: true` is required for referenced TypeScript projects; it enables incremental `.tsbuildinfo` tracking and `.d.ts` emission. `declarationMap: true` maps `.d.ts` types back to the original `.ts` files so IDE "Go to Definition" opens source code instead of generated declarations.

**Q6. What is the difference between `z.infer<typeof S>` and `z.input<typeof S>`?**
> `z.infer` (alias for `z.output`) represents the type **after** Zod transforms and defaults are applied. `z.input` represents the type **before** parsing (e.g. fields with `.default()` or `.transform()` can have a different input shape than output shape).

**Q7. When should you use `safeParse` vs `parse` in Zod?**
> Use `safeParse` at untrusted boundaries (HTTP request bodies, user forms) where validation failure is expected and you want a structured `{ success, data | error }` result without `try/catch`. Use `parse` when invalid data is an exceptional bug that should throw.

**Q8. Why does `"exports"` in `package.json` put `"types"` before `"default"`?**
> Node and TypeScript evaluate export conditions top-to-bottom. Putting `"types"` first lets TypeScript resolve `.d.ts` declarations immediately, while Node ignores `"types"` and resolves `"default"` to the runtime `.js` entry.
