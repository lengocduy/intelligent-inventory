# UI/UX Spec — Scenario B: The Intelligent Inventory Dashboard

## 1. Scope & Story Mapping
- **Requirements ref:** `US-01`, `US-02`, `US-03`, `US-04` (`specs/requirements.md`, Approved 2026-12-04)
- **Target platforms:** Web (Next.js / React — Desktop & Tablet responsive)

---

## 2. User Flows & Navigation Transitions
- **Entry point:** `/` (Inventory Dashboard — single-page workspace for the dealership manager).
- **Primary flow (Inspect & Filter):**
  1. Dashboard loads KPI Summary Cards + Filter Bar + Inventory Table/List (default sorted to surface aging stock).
  2. Manager applies Make, Model (cascading), Age bracket, or "Aging Stock Only (>90d)" toggle → list and summary counts update immediately.
- **Primary flow (Log / Update Action):**
  1. Manager clicks **"Log Action"** (or **"Update Action"**) on a vehicle row → **Action Drawer / Modal** opens with vehicle context (VIN, Make/Model/Year, Days in Inventory, current action).
  2. Manager selects a predefined action (e.g., *Price Reduction Planned*) and optional note → clicks **"Save Action"**.
  3. Loading state on submit → Drawer closes → Row updates immediately with new action badge + timestamp → Toast confirmation appears (`aria-live="polite"`).
- **Back / Cancel / Recovery paths:**
  - Clicking **Cancel**, pressing `Escape`, or clicking outside the drawer closes it without mutating vehicle state.
  - If saving fails, the drawer **stays open**, displays an inline error banner with a **Retry** button, and preserves the manager's selected action and typed note (`NFR-08`).
  - If filters yield zero matches, an empty state appears with a **"Reset All Filters"** CTA.

---

## 3. UI State Matrix (Per Screen / Async View)

| Screen / Component | Loading | Empty | Error (Recoverable) | Populated | Offline / Degraded |
|---|---|---|---|---|---|
| **KPI Summary Strip** | 4 skeleton cards | Zeroed metrics (`0` vehicles) | Subtle dash (`—`) + banner | Total Stock, Aging (>90d) Count, Avg Days, Aging Value | Last-known cached metrics + stale notice |
| **Filter & Sort Toolbar** | Disabled controls | Active (allows reset) | Disabled until retry | Interactive Make, cascading Model, Age bracket, Aging toggle, Sort | Interactive on cached data |
| **Inventory Table / Card List** | 6 skeleton rows | "No vehicles match your filters" + **Reset Filters** button | Inline error banner + **Retry** button | Vehicle rows with prominent Aging (>90d) / Critical (>120d) badges + Action status | Cached list + read-only or local-queue indicator |
| **Action Logging Modal/Drawer** | Save button spinner, inputs locked | Pre-populated defaults or blank selection | Inline alert inside modal + **Retry**; **input preserved** | Action dropdown, optional note textarea, current timestamp | Local persistence fallback or clear offline error |

---

## 4. Semantic Design Tokens & Styleguide Delta
*(Semantic token names defined in CSS custom properties / Tailwind theme — no raw hex codes or magic pixels in feature components.)*

- **Surface & Text Tokens:**
  - `color.surface.canvas` (page background), `color.surface.card` (cards/table), `color.surface.elevated` (modal/drawer), `color.surface.aging-row` (subtle warm tint for `>90d` rows)
  - `color.text.primary`, `color.text.secondary`, `color.text.muted`
- **Status & Semantic Tokens:**
  - `color.status.standard` (neutral/green for `<= 90` days)
  - `color.status.aging` (amber/orange for `91–120` days — paired with `"Aging Stock"` text badge)
  - `color.status.critical` (red for `> 120` days — paired with `"Critical Aging"` text badge)
  - `color.status.action-logged` (blue/teal for active manager intervention)
  - `color.status.error` (red border/text for validation & API errors)
- **Spacing, Radius & Typography:**
  - `space.xs` (4px), `space.sm` (8px), `space.md` (16px), `space.lg` (24px), `space.xl` (32px)
  - `radius.sm`, `radius.md`, `radius.lg`
  - `typography.heading`, `typography.body`, `typography.mono` (for VINs, stock IDs, and currency/day counts)
- **Responsive Breakpoints:**
  - **Desktop (`>= 1024px`):** 4-column KPI grid, full horizontal filter bar, structured data table.
  - **Tablet / Mobile (`< 1024px`):** 2-column (or stacked) KPI grid, wrapped filter controls, responsive card layout for vehicle items with >= 44px touch targets.

---

## 5. Component Inventory & Composition Slots

| Component | Reuse vs. New | Slots / Props Contract |
|---|---|---|
| `DashboardShell` | New | `header`, `summary`, `toolbar`, `content` |
| `KpiSummaryCard` | New | `label`, `value`, `sublabel`, `tone` (`default` \| `warning` \| `critical`), `onClick` (optional quick-filter) |
| `InventoryFilterBar` | New | `makes`, `models`, `filters`, `sortBy`, `onFilterChange`, `onSortChange`, `onReset` |
| `AgingBadge` | New | `daysInInventory` (renders `"Standard"`, `"Aging (91–120d)"`, or `"Critical (>120d)"` with icon + text) |
| `InventoryList` | New | `vehicles`, `isLoading`, `error`, `onRetry`, `onResetFilters`, `onSelectVehicleForAction` |
| `ActionModal` | New | `vehicle`, `isOpen`, `isSubmitting`, `error`, `onClose`, `onSubmit` |
| `StatusBanner` | New | `tone` (`error` \| `info` \| `success`), `title`, `message`, `actionSlot` |

---

## 6. Pre-Code Accessibility (WCAG 2.2) Checklist
- [x] Semantic landmarks (`<header>`, `<main>`, `<section>`, `<table>` with `<th scope="col">`) and native `<button>` / `<dialog>` roles.
- [x] Keyboard tab order across filters, table action buttons, and modal; focus trap + `Escape` dismiss on `ActionModal`, returning focus to the triggering button on close.
- [x] Contrast targets: >= 4.5:1 for body text and badge labels; >= 3:1 for borders/focus rings; aging status **never** conveyed by color alone (always paired with text label + icon).
- [x] `aria-live="polite"` region for filter result counts and action-save confirmations; `role="alert"` for error banners.
- [x] Minimum 44x44px interactive touch targets for buttons and filter controls on tablet viewports.
