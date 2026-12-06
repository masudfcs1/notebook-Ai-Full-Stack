# Notebook AI — Full-Stack Architecture & System Design

**Notebook AI** (workspace package root `Notebook-monorepo`) is a full-stack AI-powered intelligent digital notebook platform combining stylus handwriting, TipTap rich-text authoring, sticky-note spatial canvases, PDF upload & annotation, Fish Audio speech-to-text voice notes, cited web & document research, study tools (flashcards, quizzes, mind maps), scheduled AI automations, and real-time WebSocket collaboration.

---

## 1. Monorepo Architecture

```text
handNotebook-ai/
├── packages/
│   └── shared/                 # @inkfolio/shared — shared constants, page geometry, formats & types
├── backend/                    # Express + TypeScript + Prisma (PostgreSQL) + WebSocket (/ws) + Cron
│   ├── prisma/                 # schema.prisma (26 models, enums, composite indexes)
│   ├── src/
│   │   ├── config/             # env validation (Zod), CORS, runtime constants
│   │   ├── database/           # Prisma singleton, pool config, slow-query instrumentation, seed
│   │   ├── middlewares/        # Auth + user cache, rate limiter, Zod validation, Multer, sanitizer
│   │   ├── modules/            # 19 feature modules (controller, route, service, validation)
│   │   ├── routes/             # /api/v1 router aggregation
│   │   ├── shared/             # AI provider cascade, MemoryCacheService, WebSocket, Cron scheduler
│   │   └── app.ts / server.ts  # Express app pipeline, static uploads, graceful shutdown
│   └── tests/                  # Node test runner suites (security.test.ts, inkfolio.test.ts)
└── frontend/                   # Next.js 14 App Router + Tailwind + shadcn/ui + Redux Toolkit
    ├── components.json         # shadcn/ui configuration
    └── src/
        ├── app/                # 16 App Router pages (guest dashboard, editor, research, study, etc.)
        ├── components/         # UI primitives (Radix/shadcn), layout, editor, notebook, shared
        ├── services/           # Typed API client with JWT refresh & envelope unwrapping
        ├── store/              # Redux Toolkit store (authSlice, uiSlice)
        └── types/              # Domain interfaces aligned with @inkfolio/shared
```

---

## 2. High-Level System Design

```mermaid
flowchart LR
    Client["Next.js 14 Frontend (Port 5173)"] -->|"REST JSON + Bearer JWT / Cookies"| API["Express API Gateway (/api/v1, Port 3000)"]
    Client -->|"WebSocket + JWT (/ws)"| WS["RealtimeService (Presence, Cursors, Sync)"]

    subgraph Backend["Backend Services & Middleware"]
        API --> MW["Helmet, CORS, Compression, Rate Limit, Sanitizer, Auth Cache"]
        MW --> Modules["19 Domain Modules"]
        Modules --> Cache["MemoryCacheService (TTL + Prefix Invalidation)"]
        Modules --> AI["AiProviderService (OpenAI / Gemini / Fish Audio / Local Extractive)"]
        Modules --> Storage["Local Upload & Export Storage (/uploads/*)"]
        Cron["SchedulerService (node-cron 1m Tick)"] --> Modules
    end

    Modules -->|"Prisma Client (Pooled)"| DB[("PostgreSQL (Neon / Prisma Schema)")]
    AI -->|"Optional External Keys"| ExtAI["OpenAI / Google Gemini / Fish Audio APIs"]
```

---

## 3. Application Screenshots

### Guest Welcome & Quick Demo Launch

![Notebook AI Guest Dashboard](docs/screenshots/01-dashboard-guest.png)

### Authenticated Demo Workspace

![Notebook AI Workspace Dashboard](docs/screenshots/03-dashboard-workspace.png)

### Notebook Studio (TipTap Rich Text, Stylus Ink & Grounded AI Assistant)

![Notebook Studio Editor](docs/screenshots/04-notebook-studio.png)

### 50+ Page Template Studio

![Page Template Studio](docs/screenshots/02-templates-gallery.png)

### AI Research & Knowledge Hub

![AI Research Hub](docs/screenshots/05-ai-research.png)

### Study & Knowledge Studio (Flashcards, Quizzes & Mind Maps)

![Study Studio](docs/screenshots/06-study-studio.png)

---

## 4. Frontend Architecture (`frontend/`)

### Core Stack

- **Framework**: Next.js `14.2.25` (App Router) with React 18 & TypeScript.
- **Design System & UI**: Tailwind CSS, `tailwindcss-animate`, `class-variance-authority`, Lucide icons, Framer Motion, and **Radix UI / shadcn/ui** primitives (`Button`, `Badge`, `Card`, `Dialog`/`Modal`, `DropdownMenu`, `Tabs`, `Tooltip`, `Switch`, `Checkbox`, `Label`, `Separator`, `Popover`, `Avatar`, `Select`, `Skeleton`).
- **State & Forms**: Redux Toolkit (`authSlice`, `uiSlice`), React Hook Form + Zod (`@hookform/resolvers`), `sonner` toasts, `cmdk` global command palette (`CommandPalette`).
- **Workspace Engines**:
  - **Rich Text**: TipTap (`@tiptap/react`, `StarterKit`, tables, task lists, highlights, links, code blocks, images, fonts, colors).
  - **Stylus & Ink Canvas**: Custom multi-layer HTML5 Canvas (`drawing-canvas.tsx`) supporting pressure sensitivity, palm rejection, and page templates (`A4`, `LETTER`, `A5`, `WIDESCREEN`, `INFINITE`), paired with `sticky-notes-layer.tsx` and `@dnd-kit` page/item reordering.
  - **Documents**: `pdfjs-dist` (`3.11.174`) PDF rendering alongside resizable workspace panels (`react-resizable-panels`).

### App Router Pages (`frontend/src/app/`)

| Route                                                                                        | Purpose                                                                                          |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/`                                                                                          | Dashboard (supports guest preview & 1-click Demo User launch + authenticated workspace overview) |
| `/notebooks`, `/notebooks/[id]`                                                              | Notebook library and full split/canvas/rich-text/AI notebook studio                              |
| `/templates`                                                                                 | 50+ built-in system templates & custom page templates gallery (guest-accessible)                 |
| `/documents`                                                                                 | PDF/document library, upload, text extraction & AI context                                       |
| `/research`                                                                                  | Cited AI research sessions (web + workspace grounding)                                           |
| `/study`                                                                                     | Flashcards, quizzes & mind-map study workspace                                                   |
| `/automations`                                                                               | Scheduled AI automation workflows & run history logs                                             |
| `/settings`                                                                                  | User profile, theme, AI provider keys & security preferences                                     |
| `/shared/[token]`                                                                            | Public/token-shared read or collaborative notebook view                                          |
| `/onboarding`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | Authentication, verification, and onboarding flows                                               |

### API Client & Token Lifecycle (`frontend/src/services/api.ts`)

- Stores access and refresh tokens locally and sends `Bearer` authorization alongside `credentials: 'include'` cookies.
- Automatically deduplicates `401` token refreshes (`POST /api/v1/auth/refresh-token`) before retrying failed requests.
- Unwraps standardized `{ success, message, data, meta }` API envelopes and throws typed `ApiError` instances.

---

## 5. Backend Architecture (`backend/`)

### HTTP Middleware Pipeline (`backend/src/app.ts`)

Every request traverses a defense-in-depth middleware chain:

1. `helmet` security headers (`crossOriginResourcePolicy: cross-origin`), `x-powered-by` disabled.
2. Configured `cors` (`corsConfig`), `compression`, `express.json` / `urlencoded` with configurable body limits, and `cookie-parser`.
3. `requestIdMiddleware` (UUID correlation ID) & structured `pino` logging (`requestLoggerMiddleware`).
4. `sanitizeInput` payload sanitization.
5. Static upload serving with `X-Content-Type-Options: nosniff`, `immutable`, `dotfiles: 'deny'` under `/uploads/{image,document,audio,exports}`.
6. Liveness (`/health`) and DB readiness (`/ready` running `SELECT 1`).
7. `/api` rate limiting (`express-rate-limit`) feeding `/api/v1/*` routes, followed by `notFoundHandler` and centralized `errorHandler`.

### Domain Modules (`/api/v1/*`)

All 19 backend modules follow a strict `controller -> route -> service -> validation (Zod)` separation:

| Group                   | Modules                                                | Responsibilities                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Identity & Access**   | `auth`, `user`, `role`, `preferences`                  | Registration, email verification, OTP/reset, JWT + cookie rotation, 1-click `POST /api/v1/auth/demo-login` (`demo@inkfolio.app`), RBAC (`SUPER_ADMIN` -> `USER`), user AI keys & theme prefs |
| **Core Workspace**      | `folders`, `notebooks`, `pages`, `templates`, `search` | Folder tree, notebook CRUD/trash/restore/dashboard stats, stroke/TipTap page autosave, 50+ system templates, cross-entity search                                                             |
| **Media & Knowledge**   | `documents`, `voice-notes`, `exports`                  | Multer uploads, `pdf-parse` text extraction, voice note recording & transcription, `pdfkit` / `jszip` multi-format exports (`PDF`, `PNG`, `JPEG`, `ZIP`)                                     |
| **AI & Intelligence**   | `ai`, `research`, `study`, `tasks`                     | Grounded notebook Q&A & contextual actions, multi-source cited research sessions, flashcards/quizzes/mind maps, AI task extraction                                                           |
| **Collaboration & Ops** | `collaboration`, `automations`, `notifications`        | Notebook shares (`OWNER`/`EDITOR`/`COMMENTER`/`VIEWER`), comments, activity feed, cron-backed automations (`ONCE`/`DAILY`/`WEEKLY`/`MONTHLY`/`CRON`), real-time alerts                       |

### Key Backend Subsystems

- **AI Provider Cascade (`AiProviderService`)**: Supports user-supplied or environment-configured OpenAI (`OPENAI_API_KEY`, `gpt-4o-mini`), Google Gemini (`GEMINI_API_KEY`, `gemini-2.0-flash`), and Fish Audio (`FISH_AUDIO_API_KEY` for speech-to-text), with deterministic `local-extractive` keyword ranking (`scoreAndRankSentences`) fallback when external keys are absent.
- **Realtime Collaboration (`RealtimeService`)**: WebSocket server attached at `/ws` authenticating connections via JWT, maintaining per-user socket sets and `notebookRooms` presence maps (`pageId`, live `{ x, y }` cursors), with 30-second ping/pong heartbeat cleanup.
- **Automation Scheduler (`SchedulerService`)**: Runs a 1-minute `node-cron` tick (`* * * * *`) with an in-flight `isTicking` guard, querying `ACTIVE` automations whose `nextRunAt <= now`, completing expired schedules (`endDate`), and executing due runs with persisted `AutomationRun` logs.
- **Graceful Shutdown (`server.ts`)**: Handles `SIGINT`, `SIGTERM`, `uncaughtException`, and `unhandledRejection` by stopping the cron scheduler, closing `/ws`, draining HTTP connections with a configurable timeout, and disconnecting Prisma cleanly.

---

## 6. Database Design & Query Performance (`backend/prisma/schema.prisma`)

### PostgreSQL Data Model (26 Models)

- **Auth & Users**: `User`, `RefreshToken`, `OneTimeToken`, `LoginHistory`, `UserPreferences`
- **Notebooks & Content**: `Folder`, `Notebook`, `Page`, `PageTemplate`, `Document`, `VoiceNote`
- **AI & Research**: `AiConversation`, `AiMessage`, `ResearchSession`
- **Study & Productivity**: `FlashcardDeck`, `Flashcard`, `Quiz`, `MindMap`, `Task`
- **Collaboration & Workflows**: `NotebookShare`, `NotebookComment`, `ActivityLog`, `Automation`, `AutomationRun`, `Notification`, `ExportJob`

### Performance & Query Optimization Architecture

Because cloud PostgreSQL deployments (such as remote Neon instances) incur WAN round-trip latency, the data access layer uses five coordinated optimizations:

1. **Connection Pooling (`database/prisma.ts`)**: `buildDatasourceUrl` appends `connection_limit=15&pool_timeout=20` when missing so concurrent API handlers reuse warm database connections.
2. **In-Memory TTL Caching (`shared/cache.service.ts`)**: `MemoryCacheService` (`cacheService`) caches hot read paths with explicit invalidation on mutations:
   - `auth:user:${userId}` (`30s` TTL, invalidated via `invalidateUserAuthCache`) eliminates redundant user-lookup queries per authenticated request.
   - `templates:*` caches built-in and user template lists and avoids repeated seed writes (`createMany({ skipDuplicates: true })` instead of sequential `upsert` loops).
   - `dashboard:${userId}` (`15s` TTL, invalidated on notebook create/update/trash/restore/delete) collapses multi-query dashboard loads.
3. **Lean Field Projections**: Heavy payload columns such as `Document.extractedText` are omitted from list queries (`documents.list`) and loaded only when reading or analyzing a single document.
4. **Composite Database Indexes**: Schema indexes cover hot filter/sort combinations including `(isSystem, category, id)`, `(userId, updatedAt)`, `(userId, createdAt)`, and `(userId, status, nextRunAt)`.
5. **Configurable Slow-Query Telemetry (`config/env.ts` & `database/prisma.ts`)**: Prisma `$on('query')` logs warnings only when duration exceeds `SLOW_QUERY_THRESHOLD_MS` (default `1000ms`), separating genuine slow queries from baseline WAN RTT.

---

## 7. Local Development & Workspace Scripts

### Prerequisites

- Node.js `>=20.0.0`, npm `>=9.0.0`
- PostgreSQL database URL configured in `backend/.env` (`DATABASE_URL`, JWT/cookie secrets, optional `OPENAI_API_KEY` / `GEMINI_API_KEY` / `FISH_AUDIO_API_KEY`, `SLOW_QUERY_THRESHOLD_MS`).

### Setup & Run

```bash
npm install
npm run build:shared
npm run db:generate
npm run db:push
npm run dev
```

- **Backend API & WebSocket**: `http://localhost:3000` (`/api/v1`, `/ws`, `/health`, `/ready`)
- **Frontend Web App**: `http://localhost:5173`

### Root Scripts (`package.json`)

- `npm run dev` — Builds `@inkfolio/shared` and starts backend (`tsx watch`) + frontend (`next dev -p 5173`).
- `npm run build` — Runs `build:shared`, `build:backend` (`prisma generate` + `tsc`), and `build:frontend` (`next build`).
- `npm run start` — Starts compiled backend and frontend production servers concurrently.
- `npm run typecheck` — Runs `tsc --noEmit` across `@inkfolio/shared`, `backend` tests/source, and `frontend`.
- `npm run lint` — Runs ESLint across `backend` and `next lint` across `frontend`.
- `npm run test` — Runs backend test suites (`tests/security.test.ts` and `tests/inkfolio.test.ts`).
- `npm run check` — Runs shared build, Prettier check, lint, typecheck, tests, and full production builds.
- `npm run db:generate` / `npm run db:push` / `npm run db:migrate` / `npm run db:studio` — Prisma schema and database lifecycle helpers.
