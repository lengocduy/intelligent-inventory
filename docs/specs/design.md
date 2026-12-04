# System Design Document — Scenario B: The Intelligent Inventory Dashboard

## Sign-Off
- **Status:** Approved by Human (2026-12-04)
- **Requirements Ref:** [specs/requirements.md](./requirements.md) (Approved 2026-12-04)
- **UI/UX Spec Ref:** [specs/ui-spec.md](./ui-spec.md)

---

## 1. Executive Summary & Architectural Scope

This document defines the architecture for **Scenario B: The Intelligent Inventory Dashboard**.

Per the assessment structure (Part 2: Service Implementation), this solution implements the **Frontend layer** fully using **Next.js (React + TypeScript)** and **mocks/simulates the Backend layer** locally using Next.js Route Handlers backed by a local JSON data store (with browser `localStorage` fallback *only* in read-only environments) that mirrors the exact REST contract of the designed **Python FastAPI + PostgreSQL** backend.

This approach delivers a realistic, persistent, end-to-end user experience today while providing a clean, zero-friction migration path to the full production FastAPI service.

---

## 2. Architecture Diagram

```mermaid
flowchart TB
    User["Dealership Manager (Desktop / Tablet Browser)"]

    subgraph Frontend["Implemented Layer: Next.js Web Application"]
        UI["UI Components (KPIs, Filters, Inventory Table/Cards, Action Modal)"]
        Domain["Domain Logic (Aging Classification, Filter/Sort Engine, Validation)"]
        Client["Typed API Client + Telemetry Emitter (Correlation IDs)"]
    end

    subgraph MockBackend["Simulated Layer (Challenge Scope): Local Mock API"]
        RouteHandlers["Next.js Route Handlers (/api/v1/vehicles, /api/v1/vehicles/:id/action)"]
        MockStore["Local JSON Store / Seed Dataset + Client Persistence"]
    end

    subgraph ProdBackend["Designed Production Backend (Future Target)"]
        FastAPI["Python FastAPI Service (Pydantic + OpenTelemetry)"]
        DB[("PostgreSQL (vehicles, vehicle_actions)")]
    end

    subgraph Observability["Observability Stack (Production Target)"]
        Alloy["Grafana Alloy (Telemetry / OTLP Collector)"]
        Grafana["Grafana (Loki Logs, Prometheus Metrics, OTel Traces)"]
    end

    User -->|Interacts| UI
    UI -->|Pure state & rules| Domain
    UI -->|Fetch / Mutate| Client
    Client -->|HTTP REST + X-Correlation-ID / traceparent| RouteHandlers
    RouteHandlers <-->|Atomic Read / Write| MockStore
    Client -.->|Drop-in swap via NEXT_PUBLIC_API_BASE_URL| FastAPI
    Client -.->|Faro / Telemetry Proxy 'Prod'| Alloy
    FastAPI <-->|SQLAlchemy / AsyncPG| DB
    FastAPI -.->|OTLP Logs, Metrics, Traces| Alloy
    Alloy -.->|Route & Store| Grafana
```

---

## 3. Component Roles & Boundaries

| Component | Responsibility | Owns |
|---|---|---|
| **UI Layer (`DashboardShell`, `KpiSummaryCard`, `InventoryFilterBar`, `InventoryList`, `ActionModal`)** | Renders responsive views, manages focus/accessibility, surfaces loading/empty/error states, and delegates business rules to the domain layer. | Presentation & interaction state |
| **Domain Layer (`inventoryRules.ts`)** | Pure, framework-agnostic functions: aging classification (`daysInInventory > 90`), urgency tiering (`91–120` vs `>120`), multi-criteria AND filtering, cascading Make→Model options, sorting, and KPI aggregation. | Business invariants & calculations |
| **API Client & Telemetry (`inventoryClient.ts`, `logger.ts`)** | Executes REST calls with `X-Correlation-ID` headers, normalizes error envelopes, and emits structured client-side telemetry events (load latency, filter usage, action mutations). | Transport & observability context |
| **Simulated Backend (`src/app/api/v1/...`)** | Implements the REST contract (`/vehicles`, `/vehicles/[id]/action`, `/health`) against a seeded local JSON store with serialized atomic writes so actions persist reliably across page reloads without external DB setup. | Mocked persistence for assessment |
| **Production Backend (Designed: Python FastAPI + PostgreSQL)** | Future production owner of vehicle stock ingestion, authoritative `daysInInventory` calculation from `arrivedAt`, and audit-logged `vehicle_actions` history. | Authoritative system of record |

---

## 4. Data Flow

### 4.1 Initial Dashboard Load & Aging Classification
1. Manager opens `/`. `DashboardShell` triggers `fetchInventory()` via `inventoryClient` with a generated `X-Correlation-ID`.
2. `GET /api/v1/vehicles` returns the vehicle list with authoritative `daysInInventory` values (in production, FastAPI computes from `arrivedAt` in PostgreSQL; in challenge mode, the Next.js Route Handler serves the seeded/computed values from the local store so UI and API never drift).
3. `inventoryRules.ts` enriches each record with its derived `agingStatus` (`standard` for `<= 90`, `aging` for `91–120`, `critical` for `> 120`), computes KPI totals, and populates `InventoryFilterBar` options.
4. `InventoryList` renders vehicles sorted by oldest first by default so aging stock is immediately visible.

### 4.2 Interactive Filtering & Cascading Models
1. Manager selects a Make (e.g., `"Ford"`), Model, Age bracket, or toggles `"Aging Stock Only (>90d)"`.
2. Pure domain functions compute valid Model options for the selected Make (resetting Model if incompatible) and filter vehicles using logical **AND** across all active criteria (`BR-04`, `BR-05`).
3. KPI summary cards (reflecting the currently filtered slice alongside total dealership stock count) and visible list update synchronously in `<16ms` for typical dealership stock (50–500 vehicles).

### 4.3 Logging & Persisting a Proposed Action
1. Manager clicks **"Log Action"** on an aging vehicle; `ActionModal` opens with current status, note, and recent action history.
2. On submit, client validates that a non-empty action status is selected (`AC-03.3`) and that the optional plain-text note is within 500 characters (`NFR-04`), locking the submit button while in flight to prevent duplicate requests.
3. `PATCH /api/v1/vehicles/{id}/action` sends `{ actionStatus, note }` with `X-Correlation-ID`.
4. Mock Route Handler validates input, records `updatedAt` (ISO-8601 UTC), updates `currentAction` and appends to `actionHistory`, persists atomically to the local store, and returns the updated vehicle record.
5. UI updates the row immediately (rendered safely as plain text—never raw HTML) and announces confirmation. If the request fails (`AC-03.4`), `ActionModal` remains open, preserves the user's input, and exposes a **Retry** action.

---

## 5. Data Ownership & API Contract

### 5.1 Core Domain Model
- **Vehicle:** `id`, `vin`, `stockNumber`, `make`, `model`, `year`, `price`, `arrivedAt` (ISO date), `daysInInventory` (integer, server-authoritative), `currentAction` (`VehicleAction | null`), `actionHistory` (`VehicleAction[]`, newest first).
- **VehicleAction:** `{ status: ActionStatus, note?: string, updatedAt: string (ISO-8601 UTC) }`.
- **Predefined Action Statuses (`ActionStatus`):**
  - `PRICE_REDUCTION_PLANNED` (*Price Reduction Planned*)
  - `TRANSFER_REQUESTED` (*Transfer Requested*)
  - `AUCTION_SCHEDULED` (*Auction Scheduled*)
  - `MARKETING_BOOST` (*Marketing Boost / Campaign*)
  - `NO_ACTION_NEEDED` (*No Action Needed*)

### 5.2 REST API Surface (Shared Contract: Mock & FastAPI)

| Method & Path | Purpose | Request / Query | Response |
|---|---|---|---|
| `GET /api/v1/health` | Liveness & store readiness | — | `200 OK` `{ status, timestamp }` |
| `GET /api/v1/vehicles` | Fetch dealership inventory *(client filters in memory for `<16ms` UX; optional query params supported for backend parity)* | Optional `?make=&model=&agingOnly=` | `200 OK` `{ items: Vehicle[], total: number }` |
| `PATCH /api/v1/vehicles/:id/action` | Log or update proposed action | `{ actionStatus: ActionStatus, note?: string (<= 500 chars) }` | `200 OK` `Vehicle` / `400` / `404` / `500` |

- **Standard Error Envelope (`400` / `404` / `500`):** `{ error: { code: string, message: string, correlationId: string } }`.

---

## 6. Technology Stack & Justifications

| Layer | Choice | Justification |
|---|---|---|
| **Frontend Framework** | **Next.js (App Router) + React + TypeScript** | Type-safe component contracts, built-in Route Handlers for clean API mocking without a separate server process, and production-ready SSR/CSR flexibility. |
| **Styling & UI** | **Tailwind CSS + CSS Custom Properties** | Maps directly to W3C semantic design tokens (`ui-spec.md`) with zero runtime overhead and responsive desktop/tablet utility support. |
| **Testing** | **Vitest + React Testing Library** | Fast unit testing for pure business rules (`>90` day boundary, filter composability) and user-centric component/accessibility testing. |
| **Designed Backend** | **Python FastAPI + Pydantic + PostgreSQL** | High-performance async Python API with automatic OpenAPI schema generation, strict Pydantic validation, and relational ACID guarantees for action audit logs. |
| **Mocking Strategy** | **Next.js Route Handlers + Local JSON Store** | Keeps the repository self-contained (`npm run dev` runs everything) while exercising real HTTP fetch, error handling, and persistence across reloads. |

---

## 7. Architectural Decision Records (ADRs)

### ADR-01: Pure Domain Module for Aging & Filtering Logic
- **Decision:** Isolate all aging classification, KPI aggregation, filtering, and sorting rules in a framework-agnostic TypeScript module (`inventoryRules.ts`).
- **Rationale:** Decouples core business logic from React state/rendering, enabling fast, deterministic unit tests for edge cases (e.g., `daysInInventory === 90` vs `91`).
- **Trade-offs:** Slight extra mapping between API DTOs and view models.
- **Future path:** When inventory exceeds ~1,000 vehicles per lot, move filtering/pagination to the FastAPI + PostgreSQL query layer while keeping `agingStatus` derivation shared or server-authoritative.

### ADR-02: Next.js Route Handlers as Local Backend Stub
- **Decision:** Implement the mocked backend using Next.js `/api/v1/*` Route Handlers backed by a local JSON file with serialized atomic writes (temp-file + rename). Use browser `localStorage` **only** as a read-only-environment fallback when filesystem writes are unavailable—never as a dual primary store.
- **Rationale:** Exercises real HTTP serialization, status codes, error recovery (`AC-03.4`), and reload persistence (`BR-03`) without split-brain state, while keeping setup to a single `npm run dev` command.
- **Trade-offs:** File-based JSON storage is single-instance only and not intended for concurrent multi-user production writes.
- **Future path:** Swap `NEXT_PUBLIC_API_BASE_URL` to point to the Python FastAPI + PostgreSQL service (adding CORS, auth/RBAC headers, and optimistic concurrency on `PATCH`) without rewriting UI components.

### ADR-03: Two-Tier Aging Visual Hierarchy (91–120d vs >120d)
- **Decision:** Classify `> 90` days as Aging Stock (`BR-01`) and visually distinguish `91–120` days (*Aging*) from `> 120` days (*Critical Aging*) using semantic color + text + icon badges.
- **Rationale:** Helps dealership managers triage the most urgent holding-cost risks first while meeting WCAG 2.2 non-color-only accessibility requirements.
- **Trade-offs:** Adds one extra visual tier to the legend/badges.
- **Future path:** Make thresholds configurable per dealership or vehicle segment (e.g., luxury vs economy) via backend settings.

---

## 8. Observability Strategy (Grafana Stack Alignment)

Even in a frontend-focused implementation, observability is designed in from day one so issues can be diagnosed quickly in production using the **Grafana stack (Grafana, Loki, Prometheus, Grafana Alloy, and OTel Traces)**:
1. **Structured Logging (`logger.ts` → Grafana Alloy → Loki):**
   - Emit structured JSON logs (`level`, `timestamp`, `event`, `correlationId`, `durationMs`, `metadata`) for API calls, filter usage, and action mutations.
   - **Cardinality & Privacy Discipline:** Keep Loki stream labels strictly low-cardinality (`service`, `env`, `level`); place `correlationId` and `vehicleId` in structured metadata/JSON fields, and never log free-text manager notes or sensitive values.
   - *Local mode:* Output to structured console logs. *Production path:* Ship browser telemetry via **Grafana Faro** (or a lightweight `/api/v1/telemetry` proxy) to **Grafana Alloy** so collector credentials are never exposed to the browser.
2. **Correlation & Distributed Tracing (OTel Traces):** Every frontend request generates `X-Correlation-ID` and W3C `traceparent` headers so browser actions correlate 1:1 with FastAPI OpenTelemetry spans via **Grafana Alloy** into the OTel trace backend (e.g., Grafana Tempo), enabling direct log-to-trace navigation in Grafana.
3. **Key Metrics (Prometheus via Alloy):**
   - *Frontend:* Web Vitals (LCP, INP, CLS), API fetch latency histograms, filter interaction latency, and action-save success/failure counters (using bounded labels only—no VINs or vehicle IDs).
   - *Designed Backend (FastAPI):* Request rate, p95/p99 latency per endpoint, DB query duration, and `vehicle_actions` write throughput.
4. **Error Visibility:** React Error Boundaries + explicit API error categorization (`network`, `validation`, `server`) logged with correlation context without exposing stack traces to the user.

---

## 9. How GenAI Assisted the Design Phase

To ensure high quality and avoid "prompt-and-pray" code generation, I followed **Spec-Driven Development (SDD)** with explicit Human-in-the-Loop (HITL) gates—where the human owns the **"WHAT & WHY"** as the source of truth for business needs, and GenAI accelerates the **"HOW"** within structured architectural guardrails:
1. **Ambiguity Resolution (Phase 1 — `requirements.md`):** Used GenAI as a Product Manager partner to convert the initial prompt into testable Given/When/Then acceptance criteria—explicitly catching and locking down boundary conditions (e.g., `daysInInventory > 90` means day `90` is *not* aging) and failure recovery (`NFR-08`: preserve unsaved notes on save failure).
2. **State & Accessibility Completeness (Phase 1.5 — `ui-spec.md`):** Directed GenAI to produce a 5-state UI matrix (Loading, Empty, Error, Populated, Degraded) and WCAG 2.2 checklist *before* choosing UI libraries or writing components, preventing happy-path-only design.
3. **Trade-off & Contract Review (Phase 2 — `design.md`):** Challenged GenAI's initial options on mocking (static array vs. JSON server vs. Next.js Route Handlers) and selected Route Handlers (`ADR-02`) so the frontend exercises real REST contracts and reload persistence with zero extra setup for reviewers.
4. **Human Ownership:** Every requirement, boundary condition, ADR, and API contract was reviewed and signed off by me before any implementation task was generated.
