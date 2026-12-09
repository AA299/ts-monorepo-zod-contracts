# TypeScript Monorepo & Shared Zod Contracts

A clean, minimal learning repository demonstrating:
- **pnpm Workspaces** (`workspace:*` local package linking & strict dependency isolation)
- **Node 26 LTS Native ESM + TypeScript Project References** (`"module": "NodeNext"`, `composite: true`, `tsc -b`)
- **Shared Zod Contracts** between a backend (`node:http`) and a frontend client (`fetch`), giving both **compile-time types** and **runtime validation** from a single source of truth.

> **Want to learn & revise fast?** Read [STUDY_GUIDE.md](./STUDY_GUIDE.md) for a plain-English, interview-ready breakdown of every concept in this repo.

---

## Project Structure

```text
.
├── package.json                 # Root workspace scripts & shared devDependencies
├── pnpm-workspace.yaml          # Declares packages/* and apps/* as workspace packages
├── tsconfig.base.json           # Shared strict ESM + composite TypeScript settings
├── tsconfig.json                # Root solution config referencing all projects
├── STUDY_GUIDE.md               # In-depth interview & revision guide
├── packages/
│   └── contracts/               # @repo/contracts — shared Zod schemas & inferred types
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           └── user.ts
└── apps/
    ├── backend/                 # @repo/backend — zero-framework Node 26 HTTP API
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/server.ts
    └── frontend/                # @repo/frontend — typed fetch client validating I/O
        ├── package.json
        ├── tsconfig.json
        └── src/client.ts
```

---

## Quick Start

**Prerequisites:** Node.js `>= 26` and `pnpm`.

1. **Install dependencies and link workspace packages:**
   ```bash
   pnpm install
   ```
2. **Build all projects in dependency order (`tsc -b`):**
   ```bash
   pnpm build
   ```
3. **Run the backend (Terminal 1):**
   ```bash
   pnpm dev:backend
   ```
4. **Run the frontend client (Terminal 2):**
   ```bash
   pnpm dev:frontend
   ```

> **Windows PowerShell tip:** If `pnpm` was installed via `npm install -g pnpm` and flashes a console window with no output in PowerShell, run `pnpm.cmd dev:frontend` (or install the standalone native `pnpm.exe` via `https://get.pnpm.io/install.ps1`). If port `3001` is busy on your machine, override it with `PORT=3002` on the backend and `API_URL=http://localhost:3002` on the frontend.
