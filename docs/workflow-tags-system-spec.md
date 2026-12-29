# Workflow Tags — General System & UX Flow Specification

> **Goal:** A general, self-service Workflow Tags system where Admins dynamically create tags, define team hierarchies, and visually assign tags to **any module, tab, card/section, or individual field**—without hardcoding employees or developer rules.

---

## 1. Core Principles (Why This Replaces the Old Workflow UI)

1. **Zero Hardcoding:** The system never hardcodes *"Person X edits Field Y"*. Admins configure everything dynamically from the **Workflow Setup** page.
2. **Multi-Level Granularity:** A tag can be assigned at **three levels**:
   - **Tab Level** (e.g., Quotation → *Email* tab, *Preview* tab)
   - **Card / Section Level** (e.g., Quotation → *Details* card, *Timeline & Commercial Terms* card, *Summary / Items* card)
   - **Field / Textbox Level** (e.g., Quotation → *Details* card → specifically the *RFQ Number* input)
3. **Clear Live Visibility:** Every user opening a record immediately sees which tag/department owns each section or field.
4. **Actionable Work Queues & Hierarchy Handoffs:** Tag members don't have to hunt through 10+ records to find missing work—the system surfaces pending items and supports clean senior-to-junior handoffs.

### 1.1 Scope — All 27 Modules Covered
Using a single dynamic catalog and reusable wrappers, Workflow Tags apply uniformly across **every module and every section** in the ERP (Quotation is used only as the walkthrough example below):
- **Commercial & Sales:** Customers, Vendors & Vendor NDA, RFQs, Quotations, Estimation, Contract Review, Sales Orders, Sales Invoices
- **Purchasing & Stock:** Purchase Orders, Purchase Planning, Goods Received (GRN), Item Catalog, Inventory
- **Production, Machines & Quality:** Production Jobs, Job NCRs, Quality Control, Scheduling, Machines *(Setup & Machine Chat)*, Machinist Portal
- **People, Time & Admin:** Employees & Org Hierarchy, Clock-In / Kiosk, Calendar, Integrations (QuickBooks / Xero), Settings, Visitor Logbook, Support, Director Roadmap

---

## 2. Admin Experience: Workflow Setup & Visual Tag Builder

**Location:** Dedicated **Workflow Setup** page (never inside live Quotations, NCRs, or Orders).

### 2.1 Step-by-Step Admin Flow (Example: Quotation)
1. Admin opens **Workflow Setup** and clicks **"Configure Workflow"** → selects **Quotation** (or any module: *NCR, Sales Order, Purchase Order, Contract Review, GRN, QC, etc.*).
2. The system opens an **Interactive Template Preview** of the Quotation screen (a clean, non-editable structural replica showing all **Tabs**, **Cards/Sections**, and **Fields/Textboxes**).
3. **Hover-to-Assign Interaction:**
   - **Hovering a Tab** (e.g., *Email* tab) highlights the tab and displays a floating pill: **`+ Assign / Create Tag`**.
   - **Hovering a Card/Section** (e.g., *Details*, *Timeline*, *Summary Items*) highlights the card border and shows **`+ Assign / Create Tag`** in the top-right of the card header.
   - **Hovering an Individual Field** (e.g., *RFQ Number* textbox inside *Details*) highlights that input and shows **`+ Assign / Create Tag`**.
4. **Tag Assignment Popover / Drawer:**
   - **Pick Existing Tag** (e.g., *Sales*, *Quality*, *Accounts*, *Procurement*) **or Create New Tag** inline (Name, Description, Members + Priority Order `1..N`).
   - **Choose Enforcement Mode:**
     - `Strict` — Non-tagged users cannot edit (buttons/inputs disabled or hidden; API blocks with `403`).
     - `Soft Warning` — Non-tagged users can still edit if urgent, but the system prompts a warning, logs a violation, and notifies tag owners.
   - **Inheritance Rule:** Assigning a tag to a **Card** applies to all fields inside it unless a specific **Field** has its own override tag (e.g., *Details* = `Sales`, but *RFQ Number* inside *Details* = `Procurement`).

### 2.2 Managing Tags & Hierarchies
- Each `WorkflowTag` has an ordered list of employees (`priorityOrder: 1, 2, 3...`).
- **Priority 1** is the primary owner; **Priority 2, 3...** are backups / juniors who can receive handoffs or delegated tasks.
- Blocked/inactive users (`approval_status = 'blocked'`) are automatically flagged as unavailable and skipped in routing.

---

## 3. Live Screen Experience (What Users See on a Quotation / Record)

### 3.1 Visual Tag Badges & Tooltips
- On any live record (e.g., Quotation Form), every tagged **Tab**, **Card Header**, or **Field** displays a compact **Tag Icon / Badge** on its **right side**.
- **Hovering over the Tag Icon** shows a clean tooltip:
  - Tag Name (e.g., *Sales* or *Quality*)
  - Active Owner / Priority list (e.g., *1. Primary Owner, 2. Backup*)
  - Enforcement Mode (*Strict* or *Soft Warning*)

### 3.2 Unauthorized User Behavior
- **Strict Mode:**
  - Create / Edit / Send buttons are hidden or disabled, and tagged fields are read-only.
  - Hovering over a locked section/field shows a **disabled cursor (`not-allowed`)** and a tooltip: *"Restricted to [Tag Name] tag"*.
  - Backend `assertTagAccessForSave` rejects unauthorized mutations with `403`.
- **Soft Warning Mode:**
  - Hovering shows a subtle **disabled/warning cursor indicator** with tooltip: *"Owned by [Tag Name] — editing will notify tag owners"*.
  - If the user **edits and saves anyway**:
    1. Backend logs the edit in `RecordEditHistory` (`wasTagViolation = true`).
    2. System sends a **high-visibility notification** to all members of that tag: *"[User] edited [Field/Section] on [Quotation #123] without belonging to the [Tag Name] tag."*
    3. The acting user immediately sees a **warning toast/prompt**: *"You edited a section owned by [Tag Name]. This action has been logged and tag owners were notified."*

---

## 4. Operational Flow: Pending Work, Missing Items & Hierarchy Handoffs

### 4.1 "Where Do I See My Pending Work?" (e.g., 10 Quotations Missing Summary Items)
If a tag (e.g., *Estimation / Sales*) owns **Quotation → Summary Items**, and 10 new quotations are created today without items:
1. **Workflow Tasks Inbox / Dashboard Widget ("My Workflow Queue"):**
   - Groups pending items by **Module & Section** (e.g., *"Quotation — Summary Items: 10 pending"*).
   - Lists each quotation with its **Missing / Incomplete Reason** (e.g., *"0 line items added"*, *"RFQ Number missing"*), priority, and age.
   - Clicking an item opens the exact Quotation and scrolls directly to that section.
2. **List-View Badges:**
   - On the Quotations list table, rows with incomplete work for the logged-in user's tag show an amber **"Action Needed (Your Tag)"** badge.
3. **Auto-Completion:**
   - As soon as the required fields/items are filled and saved, the task automatically resolves (`reconcileEntityWorkflowTasks`) and disappears from the pending queue.

### 4.2 Hierarchy Handoff Flow (Passing Work to Priority 2 / Junior)
1. **Triggering Handoff:**
   - On the section header (or inside the Workflow Queue row), the active owner (Priority `1`) clicks **"Hand Off"** (or **"Assign to Next"**).
   - A compact popover shows lower-priority members in the same tag (`Priority 2`, `Priority 3`, skipping blocked/absent users) plus an optional note.
2. **Recipient Experience:**
   - **Real-Time Notification Prompt:** Recipient receives an instant notification (*"[Senior] handed off Quotation #123 — Summary Items to you"* with a direct **Open** link).
   - **Queue Update:** The task moves into the recipient's **"Assigned to Me"** bucket in the Workflow Queue, and the section unlocks for them to edit.

---

## 5. Technical Upgrade Summary (Building on Existing `mrpsystem` Engine)

| Area | Current State in `mrpsystem` | Upgrade Required |
|---|---|---|
| **Rule Granularity** | Section-level only (`EntitySectionTagRule.sectionKey`) | Add optional `fieldKey` (nullable) to `EntitySectionTagRule` so rules target **Tab (`_tab_*`)**, **Section**, or **Field**. |
| **Enforcement Mode** | Hard (`assertTagAccessForSave`) vs Soft (`tagViolationService`) decided in controller code | Add `enforcementMode: "strict" \| "warn"` column to `EntitySectionTagRule` so Admins toggle it in UI. |
| **Visual Setup UI** | Basic dropdowns in old Workflow settings | Build **Interactive Template Preview** with hover-to-assign overlays on Tabs, Cards, and Fields. |
| **Live Screen UI** | `useTagPermission` hook exists; limited wiring | Add reusable `<TagBadge />` + hover tooltip + disabled/warning cursor wrapper on Cards, Tabs, and Fields. |
| **Task Queue & Handoff** | Notifications exist (`your_turn`, `handoff`, `workflow_task`) | Upgrade **My Workflow Queue** UI with grouped missing-items counters, list-row badges, and 1-click **Hand Off** modal. |
