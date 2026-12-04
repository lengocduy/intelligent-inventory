# Intelligent Inventory Dashboard

A dealership inventory management dashboard focused on identifying aging stock (`> 90` days in inventory), visualizing key aging metrics, filtering inventory across make/model/aging status, and logging recommended dealership actions with reload persistence.

---

## Specifications & Architecture

This project follows **Spec-Driven Development (SDD)**. All requirements, UI/UX specifications, architectural decisions, and task breakdowns live under `docs/specs/`:

- [Requirements (`docs/specs/requirements.md`)](docs/specs/requirements.md)
- [UI/UX Specification (`docs/specs/ui-spec.md`)](docs/specs/ui-spec.md)
- [Technical Design & ADRs (`docs/specs/design.md`)](docs/specs/design.md)
- [Task Decomposition (`docs/specs/tasks.md`)](docs/specs/tasks.md)

---

## Developer Workflow (`Makefile`)

Run `make help` to view all available targets:

```bash
make help
```

Common commands:

- `make setup` — Install dependencies (`npm ci` / `npm install`)
- `make dev` — Start the Next.js development server
- `make lint` — Run linter checks
- `make typecheck` — Run TypeScript type checking
- `make test` — Run the Vitest test suite
- `make check` — Run the full quality gate (`lint`, `typecheck`, and `test`)
- `make build` — Build the production bundle
- `make clean` — Remove `.next/`, `out/`, `dist/`, `coverage/`, and `.temp/`

---

## AI Collaboration Narrative

> *Placeholder — to be finalized in `TASK-007` with the end-to-end Spec-Driven Development and multi-agent collaboration narrative, verification summary, and walkthrough outline.*
