# nyx

This project was created with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack), a modern TypeScript stack that combines Next.js, Self, ORPC, and more.

## Features

- **TypeScript** - For type safety and improved developer experience
- **Next.js** - Full-stack React framework
- **TailwindCSS** - Utility-first CSS for rapid UI development
- **Shared UI package** - shadcn/ui primitives live in `packages/ui`
- **oRPC** - End-to-end type-safe APIs with OpenAPI integration
- **Drizzle** - TypeScript-first ORM
- **SQLite/Turso** - Database engine
- **Turborepo** - Optimized monorepo build system
- **Biome** - Linting and formatting

## Getting Started

First, install the dependencies:

```bash
bun install
```

## Database Setup

This project uses SQLite with Drizzle ORM.

1. SQLite stores data in a local file, so no database server is needed. Applying the schema creates the file `DATABASE_URL` points to.

2. Update your `.env` file in the `apps/web` directory with the appropriate connection details if needed.

3. Apply the schema to your database:

```bash
bun run db:push
```

Then, run the development server:

```bash
bun run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser to see the fullstack application.

## UI Customization

React web apps in this stack share shadcn/ui primitives through `packages/ui`.

- Change design tokens and global styles in `packages/ui/src/styles/globals.css`
- Update shared primitives in `packages/ui/src/components/*`
- Adjust shadcn aliases or style config in `packages/ui/components.json` and `apps/web/components.json`

### Add more shared components

Run this from the project root to add more primitives to the shared UI package:

```bash
npx shadcn@latest add accordion dialog popover sheet table -c packages/ui
```

Import shared components like this:

```tsx
import { Button } from "@nyx/ui/components/button";
```

### Add app-specific blocks

If you want to add app-specific blocks instead of shared primitives, run the shadcn CLI from `apps/web`.

## Environment Configuration

Each app owns its environment schema in `.env.schema`. Varlock generates `src/env.ts` during installation; run `bun run env:generate` after changing a schema. Commit schemas, and keep secrets in ignored env files or your deployment platform.

Import the generated `ENV` accessor in application code. Shared database and auth packages receive configuration or initialized clients from the application. See [Varlock's monorepo guide](https://varlock.dev/guides/monorepos/).

Bun's automatic env loading is disabled in `bunfig.toml`; the framework integration or server bootstrap loads Varlock. Node deployments must include Varlock and its dependencies alongside the app schema.

Run standalone Node/Bun tools that use Varlock from the owning app directory so they load that app's schema and env files. `env:generate` only generates TypeScript files; it does not initialize environment values in a subsequent command.

## Clothsy try-on API

Nyx calls the [Clothsy AI try-on API](https://clothsyai.fabricvton.com/docs/api/) through the official `clothsy-ai` SDK, from the server only.

- **Mock mode (default):** `CLOTHSY_MODE=mock`. The SDK talks to an in-process fake of the API (`packages/clothsy/src/mock-server.ts`) with the same shapes, status codes, error codes, idempotency, rate limits and credit rules. No key needed and no credits spent. Put `[mock:reject-person]`, `[mock:reject-garment]` or `[mock:fail]` in a try-on title to force that outcome.
- **Live mode:** add to `apps/web/.env`:

  ```bash
  CLOTHSY_MODE=live
  CLOTHSY_API_KEY=clothsy_live_...
  ```

Garment catalog (run from `apps/web`; see `garments.example.json`):

```bash
bun run garments seed garments.json        # load or update garments
bun run garments test public/samples/model-a.jpg --yes   # try every untested garment on each photo (1 credit each in live mode)
```

Try-on flow (oRPC): `recordConsent` → `uploadPhoto` → `startTryOn` → poll `getTryOn` every 2.5 s → show `resultUrl` (served from `/api/results/<id>`). Photos and results live in `apps/web/.storage/` (git-ignored).

`CLOTHSY_CREDIT_FLOOR` (default 15) stops new try-ons once the balance falls to that level. Check the mode and balance with `POST /api/rpc/clothsyStatus`. Run the mock's tests with `bun run test`.

## Git Hooks and Formatting

- Run checks: `bun run check`

## Project Structure

```
nyx/
├── apps/
│   └── web/         # Fullstack application (Next.js)
├── packages/
│   ├── ui/          # Shared shadcn/ui components and styles
│   ├── api/         # API layer / business logic
│   ├── clothsy/     # Clothsy SDK client + in-process mock of the API
│   └── db/          # Database schema & queries
```

## Available Scripts

- `bun run dev`: Start all applications in development mode
- `bun run build`: Build all applications
- `bun run dev:web`: Start only the web application
- `bun run check-types`: Check TypeScript types across all apps
- `bun run db:push`: Push schema changes to database
- `bun run db:generate`: Generate database client/types
- `bun run db:migrate`: Run database migrations
- `bun run db:studio`: Open database studio UI
- `bun run check`: Run Biome formatting and linting
