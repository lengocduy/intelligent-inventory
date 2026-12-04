# Repository Agent Guidelines (`AGENTS.md`)

This repository implements **Scenario B: The Intelligent Inventory Dashboard** using Spec-Driven Development (SDD). All AI agents and contributors must follow these rules alongside [docs/specs/requirements.md](../docs/specs/requirements.md), [docs/specs/ui-spec.md](../docs/specs/ui-spec.md), [docs/specs/design.md](../docs/specs/design.md), and [docs/specs/tasks.md](../docs/specs/tasks.md).

---

## 1. Architecture & Code Discipline

- **Centralized Constants & Types:** Define shared domain constants (e.g., `AGING_THRESHOLD_DAYS = 90`, `CRITICAL_AGING_THRESHOLD_DAYS = 120`), enums/union types, API routes, and error codes in centralized domain/config modules. Never duplicate magic numbers, threshold logic, or status mappings across components or route handlers.
- **Pure Domain Logic:** Keep aging classification, KPI aggregation, filtering, and sorting rules in framework-agnostic TypeScript (`inventoryRules.ts`) with deterministic unit tests covering exact boundary conditions (`daysInInventory === 90` vs `91` vs `120` vs `121`).
- **Semantic Design Tokens:** Use W3C-aligned CSS custom properties (`ui-spec.md` §4) mapped through Tailwind CSS. Never hardcode component colors or rely on color alone for status communication (WCAG 2.2 AA).

## 2. Logging, Privacy & Security

- **No Raw `console.log`:** Never use `console.log`, `console.warn`, or `console.error` directly in application or API code. Route all runtime telemetry through `logger.ts`.
- **Privacy-Safe Structured Logging:** Emit structured JSON logs (`level`, `timestamp`, `event`, `correlationId`, `durationMs`, `metadata`) aligned with Grafana Loki/Alloy conventions (`design.md` §8). Keep stream labels strictly low-cardinality (`service`, `env`, `level`) and **never** log free-text manager notes, PII, or sensitive values.
- **Plain-Text Note Rendering:** Render all user-entered or persisted action notes as plain text via React text interpolation. Never use `dangerouslySetInnerHTML` or unescaped HTML rendering.

## 3. Data Persistence & Error Recovery

- **Atomic Mock-Store Writes:** The `/api/v1/*` Next.js Route Handlers persist state to a local JSON store under `.data/` using serialized atomic writes (write to temp file, then rename).
- **Single Primary Store:** Use browser `localStorage` **only** as a read-only-environment fallback when filesystem writes are unavailable—never as a dual primary store (`design.md` ADR-02).
- **Resilient Error Handling:** Preserve unsaved form inputs (e.g., action notes) on failed mutations (`NFR-08`) and return the standard error envelope `{ error: { code, message, correlationId } }`.

## 4. Workspace Hygiene & Quality Gates

- **`.temp/` Scratch Hygiene:** Place any temporary scripts, scratch data, or intermediate debugging outputs in `.temp/` (gitignored) and clean them up before committing. Never commit `.temp/` or `.data/`.
- **`make check` Gate:** Before committing or opening a PR, run `make check` (`lint`, `typecheck`, and `test`) and ensure all real checks pass with zero skipped assertions or placeholder stubs. Verify `make build` succeeds for app/UI/API changes.

## 5. Git & Delivery Discipline

- **Atomic `[TASK-NNN]` Commits:** Each task in `docs/specs/tasks.md` must land as a clean, atomic commit tagged with `[TASK-NNN]` (e.g., `feat(domain): add inventory rules and tests [TASK-002]`).
- **Human Release Gate:** Agents prepare code, tests, and PRs, but **never** auto-merge PRs or trigger production deployments autonomously.
