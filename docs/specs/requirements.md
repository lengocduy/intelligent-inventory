# Requirements — Scenario B: The Intelligent Inventory Dashboard

## Sign-Off
- **Status:** Approved by Human (2026-12-04)

---

## Context & Problem Statement
Dealership managers currently lack a real-time, actionable overview of their vehicle stock, making it difficult to spot vehicles sitting unsold for too long ("aging stock") and track interventions before holding costs erode margin.

This product provides an **Intelligent Inventory Dashboard** focused on the **user-facing web experience** (with simulated backend persistence for the assessment) so dealership managers can filter stock, immediately identify aging vehicles (>90 days in inventory), and log/persist proposed actions.

---

## Scope

### In Scope
- Interactive vehicle inventory list with real-time filtering by **make**, **model**, and **age** (including an aging-stock filter).
- Summary metrics at a glance (total vehicles, aging stock count, average days in inventory, total aging stock value).
- Automatic identification and prominent visual highlighting of **aging stock** (vehicles in inventory for strictly more than 90 days).
- Logging and persisting a **status or proposed action** (e.g., "Price Reduction Planned", "Transfer to Sister Dealership", "Wholesale / Auction", "Marketing Boost") with optional manager notes for any aging vehicle.
- Viewing the current action status and history/timestamp of the logged action per vehicle.
- Clear empty, loading, and error states when data cannot be loaded or saved.

### Out of Scope
- Live integration with external dealership management systems or real-time VIN decoding.
- Multi-user authentication, role-based access control, or approval workflows between multiple managers.
- Automated price updates pushed to third-party listing sites.
- Full server-side production persistence (simulated locally for this deliverable, while full system architecture is covered in Phase 2 Design).

### Assumptions
1. **Aging Stock Threshold:** A vehicle is classified as "aging stock" when its days in inventory is **strictly greater than 90 days** (`daysInInventory > 90`). Vehicles at exactly 90 days are not yet flagged as aging.
2. **Days in Inventory Calculation:** Age is measured in whole calendar days from the vehicle's arrival date at the dealership to the current date.
3. **Single Dealership Context:** The dashboard displays inventory for one dealership location at a time (e.g., "Keyloop Flagship Motors").
4. **Actionable Statuses:** Managers can choose from a predefined list of common dealership actions (e.g., *Price Reduction Planned*, *Transfer Requested*, *Auction Scheduled*, *Marketing Campaign*, *No Action Needed*) and optionally attach a short note.
5. **Action Scope:** While any vehicle's details can be viewed, logging a proposed action is primarily intended for aging vehicles (or any vehicle flagged for review), and the latest action status is prominently displayed on the inventory row/card.

---

## Business Rules
- **BR-01 (Aging Classification):** Any vehicle with `daysInInventory > 90` must be automatically classified as **Aging Stock** and visually distinguished from standard stock (`<= 90` days).
- **BR-02 (Tiered Urgency — Optional Visual Cue):** Vehicles aged 91–120 days are flagged as **Aging**, and vehicles aged >120 days are flagged as **Critical Aging** to help managers prioritize.
- **BR-03 (Action Persistence):** When a manager logs a status or proposed action for a vehicle, the action, optional note, and timestamp must be saved and remain visible after refreshing the page.
- **BR-04 (Filter Composability):** Selecting multiple filters (e.g., Make = "Toyota" AND Age = "Aging (>90 days)") must combine with logical AND so only vehicles matching all active criteria are shown.
- **BR-05 (Available Model Options):** When a specific Make is selected, the Model filter options should narrow to models belonging to that Make (or reset cleanly if the previously selected Model does not belong to the new Make).

---

## User Stories & Acceptance Criteria

### US-01: Filterable Inventory Visualization (`Must-have`)
As a **Dealership Manager**,  
I want **to view and filter all vehicles in my dealership's inventory by make, model, and age**,  
so that **I can quickly inspect specific segments of my stock without manually scanning spreadsheets**.

- **AC-01.1 (Happy Path — Initial Load):**
  - **Given** the dealership has vehicles in stock,
  - **When** I open the Intelligent Inventory Dashboard,
  - **Then** I see a summary of inventory metrics and a list of all vehicles showing key details (VIN/stock ID, make, model, year, price, days in inventory, and current action status).
- **AC-01.2 (Happy Path — Multi-Criteria Filtering):**
  - **Given** the inventory list is loaded with multiple makes and models,
  - **When** I filter by Make "Ford" and Age range "Aging (>90 days)",
  - **Then** only Ford vehicles with more than 90 days in inventory are displayed, and the visible count updates accordingly.
- **AC-01.3 (Edge Case — No Matching Results):**
  - **Given** I have applied a combination of filters,
  - **When** zero vehicles match all active filter criteria,
  - **Then** I see a clear empty-state message explaining no vehicles match and a one-click option to reset all filters.
- **AC-01.4 (Failure Path — Inventory Load Error):**
  - **Given** the inventory data fails to load due to a temporary outage,
  - **When** I open or refresh the dashboard,
  - **Then** I see a clear, non-technical error message and a "Retry" option instead of a blank screen.

---

### US-02: Automatic Aging Stock Identification (`Must-have`)
As a **Dealership Manager**,  
I want **vehicles in inventory for more than 90 days to be automatically identified and prominently highlighted**,  
so that **I can immediately spot high-risk stock before holding costs further reduce profit margins**.

- **AC-02.1 (Happy Path — >90 Days Highlighting):**
  - **Given** a vehicle has been in inventory for 91 days or more,
  - **When** it appears in the dashboard,
  - **Then** it is automatically tagged with a prominent "Aging Stock" indicator and visually distinct styling compared to vehicles at 90 days or fewer.
- **AC-02.2 (Boundary Condition — Exactly 90 Days):**
  - **Given** a vehicle has been in inventory for exactly 90 days,
  - **When** it appears in the dashboard,
  - **Then** it is **not** classified or badged as "Aging Stock".
- **AC-02.3 (Happy Path — Aging Stock Summary & Quick Filter):**
  - **Given** the dealership has aging vehicles,
  - **When** I view the top summary area or click the "Aging Stock Only" quick filter,
  - **Then** I see the exact count of aging vehicles and can isolate them with a single click.

---

### US-03: Log and Persist Actionable Insights (`Must-have`)
As a **Dealership Manager**,  
I want **to log and persist a status or proposed action (such as "Price Reduction Planned") for each aging vehicle**,  
so that **my team has a clear, lasting record of the intervention plan for every at-risk vehicle**.

- **AC-03.1 (Happy Path — Log Action & Persist):**
  - **Given** I am viewing an aging vehicle with no logged action,
  - **When** I select a proposed action (e.g., "Price Reduction Planned"), optionally enter a note, and submit,
  - **Then** the vehicle's displayed action status updates immediately, records the timestamp, and remains saved after I reload the page.
- **AC-03.2 (Happy Path — Update Existing Action):**
  - **Given** an aging vehicle already has a logged action (e.g., "Price Reduction Planned"),
  - **When** I change the action to "Transfer Requested" and save,
  - **Then** the updated status replaces the previous active status and the updated timestamp is shown.
- **AC-03.3 (Validation / Edge Case — Missing Action Selection):**
  - **Given** I open the action logging control for a vehicle,
  - **When** I attempt to save without selecting a valid status/action,
  - **Then** the system prevents submission and prompts me to select an action.
- **AC-03.4 (Failure Path — Save Failure Recovery):**
  - **Given** I submit a proposed action for a vehicle,
  - **When** saving the action fails,
  - **Then** the system notifies me that the update could not be saved, preserves my input so I do not lose my note, and lets me retry.

---

### US-04: Sort & Prioritize Aging Inventory (`Should-have`)
As a **Dealership Manager**,  
I want **to sort the inventory list by days in inventory, price, or action status**,  
so that **I can focus first on the oldest or highest-value aging vehicles**.

- **AC-04.1 (Happy Path — Sort by Oldest First):**
  - **Given** the inventory list is displayed,
  - **When** I sort by "Days in Inventory (Highest First)",
  - **Then** the vehicles with the most days in inventory appear at the top of the list.
- **AC-04.2 (Happy Path — Default Prioritization):**
  - **Given** I open the dashboard for the first time,
  - **When** no custom sort is chosen,
  - **Then** vehicles are ordered to surface aging or oldest stock clearly.

---

## Non-Functional Requirements

- **NFR-01 [Performance]:** Filtering, sorting, and searching the displayed inventory list must feel instantaneous to the user (sub-second visual update for typical dealership stock sizes of 50–500 vehicles).  
  *Rationale:* Managers use the dashboard during quick daily standups and floor walks.  
  *Priority:* Must-have

- **NFR-02 [Usability]:** The dashboard must be usable on both desktop monitors and tablet screens, with clear color-plus-text indicators (not color alone) for aging stock and keyboard-accessible controls.  
  *Rationale:* Dealership managers frequently check stock from tablets on the lot and need accessible, unambiguous status cues.  
  *Priority:* Must-have

- **NFR-03 [Availability]:** Not applicable for this standalone frontend assessment deliverable (simulated local data source), though graceful offline/error handling is required.  
  *Priority:* Nice-to-have

- **NFR-04 [Security]:** Not applicable for user login in this single-manager assessment scope; however, any manager-entered notes must be safely handled so text input cannot alter page behavior.  
  *Rationale:* Prevents accidental or malicious input issues in manager notes.  
  *Priority:* Must-have

- **NFR-05 [Privacy]:** Vehicle inventory records must not display sensitive customer personal information (such as buyer names or phone numbers), as stock is dealership-owned.  
  *Priority:* Should-have

- **NFR-06 [Scalability]:** The dashboard layout and filtering experience must remain responsive and uncluttered as dealership inventory grows from dozens to hundreds of vehicles.  
  *Rationale:* Multi-lot or large dealerships hold several hundred vehicles at once.  
  *Priority:* Should-have

- **NFR-07 [Auditability]:** Every logged action on a vehicle must record when it was last updated so managers know whether an intervention is recent or stale.  
  *Rationale:* Prevents duplicate or forgotten follow-ups on aging stock.  
  *Priority:* Must-have

- **NFR-08 [Recoverability]:** If saving an action fails, the manager's unsaved selection and note must remain intact for retry without requiring re-entry.  
  *Rationale:* Protects manager time during transient failures.  
  *Priority:* Must-have
