# Tasks — Scenario B: The Intelligent Inventory Dashboard

**Phase:** 3 — Task Decomposition  
**Design Ref:** [specs/design.md](./design.md) (`Approved by Human 2026-12-04`)  
**UI/UX Ref:** [specs/ui-spec.md](./ui-spec.md)  
**Requirements Ref:** [specs/requirements.md](./requirements.md) (`Approved by Human 2026-12-04`)

---

## Dependency DAG

```text
TASK-000 (Repo Baseline: .agents/AGENTS.md, .gitignore, Makefile, README.md skeleton)
   │
   ▼
TASK-001 (Next.js + Tailwind + Vitest + Semantic Tokens)
   │
   ▼
TASK-002 (Domain Types + Pure inventoryRules.ts + Unit Tests)
   ├──────────────────────────┐
   ▼                          ▼
TASK-003                   TASK-004
(Mock JSON Store &         (Typed inventoryClient.ts,
 /api/v1 Route Handlers)    localStorage fallback & logger.ts)
   │                          │
   │                          ▼
   │                       TASK-005
   │                       (KPI Cards, FilterBar, AgingBadge,
   │                        InventoryList, DashboardShell)
   │                          │
   │                          ▼
   │                       TASK-006
   │                       (ActionModal + History + Error Recovery
   │                        + Dashboard Integration Tests)
   └──────────────┬───────────┘
                  ▼
               TASK-007
               (Full QA Verification, Final README +
                AI Collaboration Narrative)
```

---

## Pre-Loop Checklist
- [x] `design.md` has `Status: Approved by Human`
- [x] Every task maps to `design.md` and `requirements.md`
- [x] Every task names its target role blueprint and stack reference
- [x] Shared contracts and domain types are sequenced before consumers
- [x] No circular dependencies exist
- [x] "Done when" conditions are objectively verifiable
- [x] Every task enforces atomic commit discipline with its explicit `[TASK-NNN]` tag

---

## Task Breakdown

### TASK-000: Establish Repository Baseline, AI Governance, and Developer DX
**Role & Skill:** `devops_eng` → `devops-blueprint`  
**Design ref:** `design.md` §6, §9 (How GenAI Assisted the Design Phase) & Keyloop Deliverable #2  
**Requirement ref:** Project governance & developer workflow  
**Depends on:** none  
**Estimated size:** S

**What to do:**
- Create `.agents/AGENTS.md` tailored to this repository (centralized constants/types, no raw `console.log`, privacy-safe structured logging, atomic mock-store writes, plain-text note rendering, `.temp/` scratch hygiene, `make check` gate, and atomic `[TASK-NNN]` commit discipline).
- Create `.gitignore` covering `node_modules/`, `.next/`, `.temp/`, `.data/` (runtime mock JSON store), coverage outputs, and local env files.
- Create `Makefile` with thin, ergonomic targets (`setup`, `dev`, `test`, `lint`, `typecheck`, `check`, `build`, `clean`) delegating to `npm`.
- Create `README.md` skeleton with project overview, links to `docs/specs/`, `make` build/run/test instructions, and a placeholder section for the **AI Collaboration Narrative** (to be finalized in `TASK-007`).

**Done when:**
- [x] `.agents/AGENTS.md`, `.gitignore`, `Makefile`, and `README.md` exist in the repository
- [x] `make help` (or `make` targets) are cleanly documented and valid
- [x] Dedicated atomic commit created: `chore(repo): add agent rules gitignore makefile and readme skeleton [TASK-000]`

---

### TASK-001: Scaffold Next.js App, Test Harness, and Semantic Design Tokens
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §6 (Technology Stack) & `ui-spec.md` §4 (Semantic Design Tokens)  
**Requirement ref:** `NFR-01`, `NFR-02`  
**Depends on:** TASK-000  
**Estimated size:** S

**What to do:**
- Initialize a Next.js (App Router, TypeScript, Tailwind CSS) project in the repository root (preserving `docs/specs/`, `.agents/`, `Makefile`, `README.md`).
- Configure Vitest, `@testing-library/react`, `@testing-library/jest-dom`, and `@testing-library/user-event`, and wire `package.json` scripts to match `Makefile` targets (`dev`, `test`, `lint`, `typecheck`, `build`).
- Define semantic W3C-aligned CSS custom properties (`color.surface.*`, `color.text.*`, `color.status.*`, `space.*`, `radius.*`) in global styles and map them in Tailwind configuration.

**Done when:**
- [x] `make check` and `make build` succeed cleanly (with a baseline smoke test)
- [x] Semantic design tokens from `ui-spec.md` §4 are defined without hardcoded component colors
- [x] Dedicated atomic commit created: `chore(frontend): scaffold nextjs typescript vitest and semantic tokens [TASK-001]`

---

### TASK-002: Implement Domain Types, Constants, and Pure `inventoryRules.ts` Engine
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §3, §4.1–4.2, §5.1, ADR-01, ADR-03  
**Requirement ref:** `BR-01`–`BR-05`, `US-01`, `US-02`, `US-04`  
**Depends on:** TASK-001  
**Estimated size:** M

**What to do:**
- Define centralized constants in `src/lib/constants.ts` (aging thresholds `90` / `120`, note max length `500`, `ActionStatus` values & labels) and domain types in `src/types/index.ts`.
- Implement pure functions in `src/domain/inventoryRules.ts`:
  - `classifyAging(daysInInventory)`: `standard` (`<= 90`), `aging` (`91–120`), `critical` (`> 120`).
  - `getAvailableModels(vehicles, selectedMake)`: cascading model options (`BR-05`).
  - `filterVehicles(vehicles, filters)`: logical AND across Make, Model, Age bracket, and `agingOnly` (`BR-04`).
  - `sortVehicles(vehicles, sortBy)`: oldest-first default, price, and action status (`US-04`).
  - `computeKpiSummary(allVehicles, filteredVehicles)`: total stock, filtered count, aging count (`>90d`), average days, and aging stock value.
- Write comprehensive unit tests covering the `90` vs `91` day boundary (`AC-02.2`), `120` vs `121` boundary, filter composability, and cascading model reset.

**Done when:**
- [x] All unit tests in `src/domain/__tests__/inventoryRules.test.ts` pass via `make test`
- [x] `daysInInventory === 90` is verified as `standard` and `91` as `aging`
- [x] Dedicated atomic commit created: `feat(domain): add inventory types constants and pure aging filter rules [TASK-002]`

---

### TASK-003: Implement Mock JSON Persistence Store and `/api/v1` Route Handlers
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §3, §4.3, §5.2, ADR-02  
**Requirement ref:** `BR-03`, `AC-01.1`, `AC-03.1`, `AC-03.2`, `NFR-04`, `NFR-07`  
**Depends on:** TASK-002  
**Estimated size:** M

**What to do:**
- Create an immutable realistic dealership seed dataset (`src/data/seedVehicles.json`) with 18–24 vehicles spanning multiple makes/models and ages (`<= 90`, `91–120`, `> 120`, including an exact `90`-day boundary vehicle).
- Implement `src/server/inventoryStore.ts` copying seed data on first read into a gitignored runtime store (`.data/inventory.json`, overridable via `INVENTORY_STORE_PATH` for isolated tests) with serialized atomic file writes (temp-file + rename). If filesystem writes fail in a read-only environment, return `503` with error code `STORE_READ_ONLY`.
- Implement Next.js Route Handlers:
  - `GET /api/v1/health`
  - `GET /api/v1/vehicles`
  - `PATCH /api/v1/vehicles/[id]/action` (validates `ActionStatus` enum and `note <= 500` chars, records ISO-8601 `updatedAt`, updates `currentAction` and prepends to `actionHistory`, echoes `X-Correlation-ID` and `traceparent`).
- Write Route Handler integration tests covering happy path, reload persistence, invalid status/note > 500 chars (`400`), unknown vehicle (`404`), and read-only store error (`503` `STORE_READ_ONLY`).

**Done when:**
- [x] All Route Handler tests pass via `make check`
- [x] `PATCH` updates persist in the local JSON store and return the standard error envelope on invalid requests
- [x] Dedicated atomic commit created: `feat(api): add mock json store and v1 route handlers [TASK-003]`

---

### TASK-004: Implement Typed API Client, Read-Only Fallback, and Structured Logger
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §3, §8 (Observability Strategy), ADR-02  
**Requirement ref:** `AC-01.4`, `AC-03.4`, `NFR-08`  
**Depends on:** TASK-002  
**Estimated size:** S

**What to do:**
- Implement `src/lib/logger.ts` emitting structured JSON logs (`level`, `timestamp`, `event`, `correlationId`, `durationMs`, `metadata`) without logging free-text notes or sensitive values.
- Implement `src/lib/inventoryClient.ts` with `fetchVehicles()` and `updateVehicleAction()`, attaching `X-Correlation-ID` and W3C `traceparent` headers, normalizing error envelopes, and providing `localStorage` fallback **only** when the API returns `503` (`STORE_READ_ONLY`) (`ADR-02`).
- Write unit tests mocking `fetch` for correlation/`traceparent` header injection, error normalization, and `STORE_READ_ONLY` fallback behavior.

**Done when:**
- [x] Unit tests for `inventoryClient` and `logger` pass via `make check`
- [x] No free-text manager notes are emitted in structured log metadata
- [x] Dedicated atomic commit created: `feat(client): add typed inventory api client and structured logger [TASK-004]`

---

### TASK-005: Build Dashboard Shell, KPIs, Filter Bar, and Inventory List UI
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §3, §4.1–4.2, ADR-03 & `ui-spec.md` §2–6  
**Requirement ref:** `US-01`, `US-02`, `US-04`, `NFR-01`, `NFR-02`  
**Depends on:** TASK-001, TASK-002, TASK-004  
**Estimated size:** L

**What to do:**
- Implement `KpiSummaryCard`, `InventoryFilterBar` (Make, cascading Model, Age bracket, 1-click "Aging Stock Only" toggle, Sort, Reset), `AgingBadge` (color + icon + text), `StatusBanner`, `InventoryList` (desktop table + responsive tablet/mobile cards), `DashboardShell`, a React Error Boundary (`design.md` §8.4), and wire them in `src/app/page.tsx`.
- Implement all UI states from `ui-spec.md` §3: skeleton loading, empty filter state with "Reset All Filters" CTA, recoverable load error banner with "Retry", degraded/read-only notice, and populated state.
- Add React Testing Library component tests verifying filtering, cascading model reset, `=90` vs `>90` badge rendering, empty state, and error retry.

**Done when:**
- [x] Component tests cover `US-01`, `US-02`, and `US-04` including loading, empty, and error states
- [x] Aging badges always pair color with explicit text labels (`WCAG 2.2`)
- [x] Dedicated atomic commit created: `feat(ui): build inventory dashboard kpis filters and list [TASK-005]`

---

### TASK-006: Build Action Logging Modal, History View, and Error Recovery Flow
**Role & Skill:** `frontend_eng` → `frontend-blueprint` (`references/nextjs.md`)  
**Design ref:** `design.md` §4.3, §5.1 & `ui-spec.md` §2–3, §6  
**Requirement ref:** `US-03` (`AC-03.1`–`AC-03.4`), `NFR-04`, `NFR-07`, `NFR-08`  
**Depends on:** TASK-005  
**Estimated size:** M

**What to do:**
- Implement `ActionModal` with vehicle context header, action status selector, 500-char plain-text note input with character counter, recent `actionHistory` list, and duplicate-submit lock while in flight.
- Implement validation (`AC-03.3`: prevent submit without valid action), error recovery (`AC-03.4` / `NFR-08`: keep modal open, preserve user input, show Retry), focus trap, `Escape` key dismiss, and `aria-live="polite"` confirmation announcement.
- Write RTL integration tests covering action creation, update, missing-selection validation, and save-failure input preservation + retry.

**Done when:**
- [x] Integration tests for `AC-03.1` through `AC-03.4` pass via `make check`
- [x] Focus returns to the triggering row button on modal close
- [x] Dedicated atomic commit created: `feat(ui): add action logging modal with validation and error recovery [TASK-006]`

---

### TASK-007: QA Verification and Final README + AI Collaboration Narrative
**Role & Skill:** `qa_engineer` → `qa-blueprint` & `frontend_eng`  
**Design ref:** `design.md` §8–9 & Keyloop Assessment Deliverable 2  
**Requirement ref:** All (`US-01`–`US-04`, `NFR-01`–`NFR-08`)  
**Depends on:** TASK-003, TASK-006  
**Estimated size:** M

**What to do:**
- Run `make check`, `make build`, and a live end-to-end smoke check against the running app (`GET /api/v1/vehicles`, `PATCH /api/v1/vehicles/:id/action`, and reload persistence), verifying all tests, TypeScript checks, linting, and production build pass cleanly.
- Finalize `README.md` with verified build/run/test instructions, `make` command reference, and the complete **AI Collaboration Narrative** (SDD workflow, HITL gates, verification strategy, and lessons learned).

**Done when:**
- [x] `make check`, `make build`, and live `GET`/`PATCH` reload persistence verification pass after all final edits
- [x] `README.md` includes verified commands and the completed AI Collaboration Narrative
- [x] `Dedicated atomic commit created`: `docs(deliverables): finalize readme ai narrative and video script [TASK-007]`

**Human Release Gate (Post-TASK-007 — Human Only):**
- [ ] Human records and submits the 5–10 minute video walkthrough (Deliverable #3)

---

## Traceability Log

| Task ID | Title | Status | Commit SHA |
|---|---|---|---|
| TASK-000 | Establish Repository Baseline, AI Governance, and Developer DX | Done | `a04cde4` |
| TASK-001 | Scaffold Next.js App, Test Harness, and Semantic Design Tokens | Done | `1db15ce` |
| TASK-002 | Implement Domain Types, Constants, and Pure `inventoryRules.ts` Engine | Done | `981d30a` |
| TASK-003 | Implement Mock JSON Persistence Store and `/api/v1` Route Handlers | Done | `1af6aab` |
| TASK-004 | Implement Typed API Client, Read-Only Fallback, and Structured Logger | Done | `16dfcc4` |
| TASK-005 | Build Dashboard Shell, KPIs, Filter Bar, and Inventory List UI | Done | `7e98444` |
| TASK-006 | Build Action Logging Modal, History View, and Error Recovery Flow | Done | `66fe3cb` |
| TASK-007 | QA Verification and Final README + AI Collaboration Narrative | Done | `dd6a705` |
