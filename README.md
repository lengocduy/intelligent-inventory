# Intelligent Inventory Dashboard

A dealership inventory management dashboard built with Next.js (App Router), TypeScript, and Tailwind CSS. It helps dealership managers identify aging stock (`> 90` days in inventory), monitor real-time aging KPIs, filter inventory across make, model, and aging brackets, and log recommended dealership actions with reload persistence.

---

## Specifications & Documentation

This project follows **Spec-Driven Development (SDD)**. All requirements, UI/UX specifications, architectural decisions, task breakdowns, and walkthrough materials live under `docs/`:

- [Requirements (`docs/specs/requirements.md`)](docs/specs/requirements.md) — User stories (`US-01`–`US-04`), non-functional requirements (`NFR-01`–`NFR-08`), and Given/When/Then acceptance criteria.
- [UI/UX Specification (`docs/specs/ui-spec.md`)](docs/specs/ui-spec.md) — 5-state UI matrix, semantic W3C design tokens, responsive layout, and WCAG 2.2 AA accessibility rules.
- [Technical Design & ADRs (`docs/specs/design.md`)](docs/specs/design.md) — System architecture, `/api/v1` contract, ADRs, Grafana observability alignment, and GenAI design notes.
- [Task Decomposition (`docs/specs/tasks.md`)](docs/specs/tasks.md) — DAG-ordered implementation tasks (`TASK-000`–`TASK-007`).

---

## Quick Start & Developer Workflow

### Prerequisites

- **Node.js** 20+ and **npm**
- **GNU Make** (optional, for `make` wrapper targets)

### Setup, Run, & Verify (`Makefile` & `npm`)

Run `make help` to view all available targets, or use the `npm` equivalents directly:

| Action | Make Target | `npm` Equivalent | Description |
|---|---|---|---|
| Install dependencies | `make setup` | `npm ci` (or `npm install`) | Installs packages from `package-lock.json` |
| Start dev server | `make dev` | `npm run dev` | Starts Next.js dev server at `http://localhost:3000` |
| Lint code | `make lint` | `npm run lint` | Runs ESLint (`eslint .`) |
| Typecheck | `make typecheck` | `npm run typecheck` | Runs TypeScript compiler check (`tsc --noEmit`) |
| Run tests | `make test` | `npm test` | Runs Vitest suite (`vitest run`) |
| Full quality gate | `make check` | `npm run lint && npm run typecheck && npm test` | Runs lint, typecheck, and all tests |
| Production build | `make build` | `npm run build` | Builds the optimized Next.js production bundle |
| Start production | — | `npm start` | Serves the built production bundle |
| Clean artifacts | `make clean` | — | Removes `.next/`, `out/`, `dist/`, `coverage/`, `.temp/` |

### Environment Configuration

- `NEXT_PUBLIC_API_BASE_URL` *(optional)*: Defaults to relative same-origin `/api/v1` Next.js Route Handlers. Set this to point the frontend at an external backend (e.g., a FastAPI service) without changing UI or client code.

---

## Project Structure

```text
src/
├── domain/                  # Pure, framework-agnostic business logic
│   ├── inventoryRules.ts    # 90/120-day aging classification, KPI aggregation, filtering, sorting
│   └── __tests__/           # Exact boundary & deterministic domain unit tests
├── server/                  # Server-side persistence & API helpers
│   ├── inventoryStore.ts    # Atomic JSON file store (.data/) with serialized writes & EROFS detection
│   └── routeHelpers.ts      # Correlation ID extraction, error envelopes, request helpers
├── app/
│   ├── api/v1/              # Next.js Route Handlers implementing the REST contract
│   │   ├── health/route.ts
│   │   ├── vehicles/route.ts
│   │   ├── vehicles/[id]/action/route.ts
│   │   └── __tests__/       # Route handler contract & STORE_READ_ONLY tests
│   ├── globals.css          # Semantic W3C design tokens mapped to Tailwind CSS
│   ├── layout.tsx           # Root layout & metadata
│   └── page.tsx             # Dashboard entry page
├── lib/                     # Shared client utilities, telemetry, and configuration
│   ├── constants.ts         # Centralized thresholds (90d/120d), action statuses, error codes
│   ├── inventoryClient.ts   # Typed API client with correlation headers & STORE_READ_ONLY fallback
│   ├── logger.ts            # Privacy-safe structured JSON logger (Grafana Loki/Alloy aligned)
│   └── __tests__/           # Client, fallback, and logger unit tests
├── components/              # Accessible React UI components (WCAG 2.2 AA)
│   ├── DashboardShell.tsx   # Main container coordinating KPIs, filters, list, and modal state
│   ├── KpiSummaryCard.tsx   # Total vehicles, aging count/%, and aging stock value cards
│   ├── InventoryFilterBar.tsx # Cascading Make → Model filters, age bracket, search, and sort
│   ├── InventoryList.tsx    # Responsive table/card inventory view with aging highlights
│   ├── AgingBadge.tsx       # Color + text + icon aging tier badges
│   ├── ActionModal.tsx      # Action logging modal with history, validation, & error recovery
│   ├── StatusBanner.tsx     # Degraded/read-only and error feedback banners
│   ├── DashboardErrorBoundary.tsx # Graceful React Error Boundary
│   └── __tests__/           # React Testing Library component & interaction tests
├── data/
│   └── seedVehicles.json    # Realistic dealership seed inventory (including boundary ages)
└── types/
    └── index.ts             # Shared TypeScript interfaces & API envelope types
```

---

## AI Collaboration Narrative

Rather than relying on ad-hoc "prompt-and-pray" code generation, this project was engineered using **Spec-Driven Development (SDD)** with explicit **Human-in-the-Loop (HITL) gates**. The human engineer owned the **"WHAT & WHY"** as the source of truth for dealership business needs, while GenAI accelerated the **"HOW"** within strict architectural, accessibility, and observability guardrails.

### 1. Phased SDD Workflow & HITL Sign-Off Gates

- **Phase 1 — Requirements (`docs/specs/requirements.md`):** GenAI acted as a Product Manager partner to translate the initial problem statement into testable Given/When/Then acceptance criteria (`US-01`–`US-04`, `NFR-01`–`NFR-08`).
  - *Ambiguity resolution:* Early review caught edge cases in aging thresholds and failure states—locking down `daysInInventory > 90` (so day `90` is *Standard* and day `91` is *Aging*), defining a `> 120` day *Critical* tier, and requiring unsaved manager notes to be preserved if a save mutation fails (`NFR-08`).
- **Phase 1.5 — UI/UX Specification (`docs/specs/ui-spec.md`):** Before writing components or selecting UI primitives, GenAI generated a **5-state UI matrix** (*Loading*, *Empty*, *Error*, *Populated*, *Degraded/Read-Only*), semantic W3C design tokens, and a WCAG 2.2 AA checklist (keyboard navigation, focus return on modal close, and non-color-only status indicators).
- **Phase 2 — Technical Design & ADRs (`docs/specs/design.md`):** GenAI proposed multiple mocking strategies (static in-memory array vs. standalone JSON server vs. Next.js Route Handlers). Human review selected **Next.js Route Handlers backed by an atomic `.data/` JSON store (`ADR-02`)** so the frontend exercises real `/api/v1` REST contracts and reload persistence with zero external setup, while `localStorage` is restricted strictly to a `503 STORE_READ_ONLY` fallback.
- **Phase 3 & 4 — Task DAG & Verification (`docs/specs/tasks.md`):** Implementation was decomposed into atomic, dependency-ordered tasks (`TASK-000`–`TASK-007`), each verified against lint, TypeScript, and automated tests before moving forward.

### 2. Observability & Production Readiness by Design

Even with a local mocked backend, observability was designed in from day one (`design.md` §8) to align with the **Grafana stack (Grafana, Loki, Prometheus, Grafana Alloy, and OTel Traces)**:
- `src/lib/logger.ts` emits structured JSON logs (`level`, `timestamp`, `event`, `correlationId`, `durationMs`, `metadata`) with low-cardinality labels (`service`, `env`, `level`) and zero free-text manager notes or PII.
- `src/lib/inventoryClient.ts` attaches `X-Correlation-ID` and W3C `traceparent` headers to every API call so browser actions correlate 1:1 with future FastAPI OpenTelemetry spans.

### 3. Multi-Layer Verification Strategy (Vitest + RTL)

Quality is enforced through a multi-layer automated test suite rather than manual spot-checking alone:
- **Domain Unit Tests (`src/domain/__tests__/inventoryRules.test.ts`):** Deterministic checks on exact boundary conditions (`90` vs `91`, `120` vs `121`), KPI math, cascading Make → Model filtering, and sorting.
- **API Route Contract Tests (`src/app/api/v1/__tests__/routes.test.ts`):** Verifies `GET /api/v1/vehicles`, `PATCH /api/v1/vehicles/:id/action`, validation error envelopes, reload persistence, and `503 STORE_READ_ONLY` handling.
- **Client & Logger Tests (`src/lib/__tests__/`):** Tests typed API requests, correlation headers, `STORE_READ_ONLY` `localStorage` fallback, and structured log redaction.
- **UI & Accessibility Tests (`src/components/__tests__/`, `src/app/__tests__/`):** React Testing Library + `user-event` tests covering filter interactions, modal validation, history rendering, note preservation on failed saves, and keyboard/focus management.
