# Workflow Tags — Functional Flow & Developer Guide

> **Branch:** `feature/workflow-tags` (Frontend UI is implemented and builds cleanly; backend is currently untouched so backend logic can be wired alongside this spec.)

This document explains **every component built on the frontend**, **how each user flow works step by step**, and **what the backend needs to store and enforce** to make every feature live across all 27 modules.

---

## 1. Frontend Components Built (Overview)

| Area | File | What It Does |
|---|---|---|
| **Module/Section/Field Catalog** | `frontend/src/lib/workflowCatalogFallback.ts` | Defines all **27 modules**, their tabs, sections, conditional sub-panels (e.g. Quotation `Partially Won` & `BOM/Routing`, Job `NCR` sections 1–6), and fields. Merged with `GET /api/workflow/sections` in `workflowService.ts`. |
| **Visual Tag Builder** | `frontend/src/components/settings/WorkflowVisualBuilder.tsx` | New **Visual Tag Builder** tab inside `/settings/tags` (`TagManagementPage.tsx`). Lets admins pick any module and click **Whole Page**, **Section**, or **Field** to assign tags, choose `Lock` vs `Warn`, and reorder member priorities. |
| **Permission Hook** | `frontend/src/hooks/useTagPermission.ts` | Calls `GET /api/workflow/my-permissions?entityType=...` and resolves permissions with **Field → Section → Whole Page** inheritance. |
| **Live Screen Wrappers & Badges** | `frontend/src/components/shared/WorkflowTagBadge.tsx`<br>`frontend/src/components/shared/TagGatedSection.tsx`<br>`frontend/src/components/shared/TagGatedField.tsx`<br>`frontend/src/components/shared/TagGatedTab.tsx` | Displays tag ownership pills + hover tooltips on live forms, locks restricted sections/fields in `strict` mode, or shows a warning toast & logs overrides in `warn` mode. |
| **Wired Sample Screens** | `QuotationForm.tsx`, `QuotationBillingInfoCard.tsx`, `JobNcrsPanel.tsx`, `JobNcrCreatePage.tsx` | Live examples showing section-level gating, field-level gating (`RFQ` on Quotation), and button/form gating (`Job NCR`). |
| **Task Queue & Handoff** | `frontend/src/components/dashboard/DashboardWorkflowTasks.tsx`<br>`frontend/src/components/workflow/WorkflowTaskList.tsx`<br>`frontend/src/components/workflow/WorkflowHandoffModal.tsx` | Groups pending tasks by `Module — Section`, filters by tag, and opens a **Hand Off** modal showing the tag's priority hierarchy (`#1, #2, #3...`). |
| **Notifications Filtering** | `frontend/src/components/notifications/NotificationDropdownPanel.tsx`<br>`frontend/src/pages/notifications/NotificationsPage.tsx` | Adds **`All`**, **`Handoffs`**, and **`Overrides`** filter pills/tabs to separate workflow handoffs from tag-violation alerts. |

---

## 2. End-to-End Functional Flows

### Flow A: Admin Configures Workflow Tags (`/settings/tags` → Visual Tag Builder)
1. Admin opens **Settings → Workflow Tags** (`/settings/tags`) and clicks the **Visual Tag Builder** tab.
2. Admin selects any **Module** (e.g., *Quotation*, *Job NCR*, *Purchase Order*, *Machines*, *Quality Control*, etc.) and optionally filters by **Tab** (*Details*, *Items*, *Preview*, *Email*, etc.).
3. Admin clicks on one of three levels:
   - **Whole Page** (`sectionKey = "_full_page"`, `fieldKey = ""`) — applies to all sections unless overridden.
   - **Section Header** (e.g. `timeline_commercial_terms`, `fieldKey = ""`) — applies to that card/section.
   - **Individual Field** (e.g. `sectionKey = "timeline_commercial_terms"`, `fieldKey = "rfq_number"`) — overrides section rules for just that field.
4. The right-side panel opens:
   - **1. Who owns this?** Select one or more tags (or click **+ New tag** to create one inline via `POST /api/workflow/tags`).
   - **2. If someone else tries to edit:**
     - **Lock it (`strict`):** Non-members are blocked from editing.
     - **Warn & log (`warn`):** Non-members can edit, but the system logs the override and notifies tag owners.
   - **Priority Order:** Reorder members (`#1`, `#2`, `#3...`) via `PUT /api/workflow/tags/:id/members/reorder`.
5. Clicking **Save Rule** sends:
   ```json
   PUT /api/workflow/section-rules
   {
     "entityType": "quotation",
     "sectionKey": "timeline_commercial_terms",
     "fieldKey": "rfq_number",
     "enforcementMode": "warn",
     "requiredTagIds": [3]
   }
   ```
   Clicking **Remove** sends `requiredTagIds: []` for that `(entityType, sectionKey, fieldKey)`.

---

### Flow B: Live Screen Behavior (Sections, Fields & Buttons)
1. When any user opens a record (e.g. `QuotationForm` or `JobNcrCreatePage`), `useTagPermission(entityType, sectionKey, fieldKey?)` fetches `GET /api/workflow/my-permissions?entityType=...`.
2. **Permission Resolution Order:**
   - If a **Field rule** exists for `sectionKey.fieldKey`, use it.
   - Otherwise, inherit from the **Section rule** (`sectionKey`) + **Whole Page rule** (`_full_page`).
   - If no rules exist, `hasPermission = true`.
3. **Visual & Interaction Behavior:**
   - **`WorkflowTagBadge`:** Shows the owning tag name(s) on the right side of the section/field. Hovering shows who owns it and whether it's locked or soft-warning.
   - **If user has the tag (`hasPermission = true`):** Full access. If they are the active owner and lower-priority members exist, `<TagGatedSection>` shows a **Pass to next** button.
   - **If user does NOT have the tag + Mode is `Lock it (strict)`:**
     - UI disables/overlays the section or field (`cursor-not-allowed`) and hides/locks restricted actions (e.g., `View` instead of `View / Edit` in `JobNcrsPanel`).
     - Backend rejects save requests with `403`.
   - **If user does NOT have the tag + Mode is `Warn & log (warn)`:**
     - First focus/edit shows a warning toast (*"Editing will notify tag owners"*).
     - On save, backend records the edit in `record_edit_history` (`was_tag_violation = 1`) and sends a `tag_violation` notification to all members of the required tag.

---

### Flow C: My Workflow Tasks & Hierarchy Hand Off
1. **Task Queue (`DashboardWorkflowTasks` + `WorkflowTaskList`):**
   - Calls `GET /api/workflow/my-tasks?includeCompleted=false&grouped=true`.
   - Displays a summary count (`N pending • M handed off to you`), **Tag filter pills**, and groups tasks by **`Module — Section`** (e.g., `Quotation — quotation items` with `10 Pending`).
   - Each row provides **Start** (`pending → processing`), **Complete** (`processing → completed`), **Open** (navigates to the record), and **Hand Off**.
2. **Hand Off Modal (`WorkflowHandoffModal`):**
   - Clicking **Hand Off** loads `GET /api/workflow/tags` and `GET /api/workflow/tags/:tagId/assignable-members`.
   - Shows the tag's full priority list (`#1 Current`, `#2 Available`, `#3 Unavailable / Blocked`) plus an optional note.
   - Clicking **Confirm Hand Off** calls `POST /api/workflow/handoff` with `{ tagId, entityType, entityId, sectionKey }`, passing active ownership to the next available member and sending them a `handoff` notification.

---

### Flow D: Notifications (`All` / `Handoffs` / `Overrides`)
- Both the header bell (`NotificationDropdownPanel`) and `/notifications` (`NotificationsPage`) include filter pills:
  - **Handoffs:** Shows `handoff`, `your_turn`, `workflow_task`, and `section_ready` notifications (clicking opens the target record/section).
  - **Overrides:** Shows `tag_violation` notifications (sent when someone edits a `warn` section/field without the required tag, linking to the record/audit log).

---

## 3. What Works Today vs. What Backend Needs to Wire

### Already Works with Current Backend
- Creating/editing tags and reordering member priorities (`/api/workflow/tags*`).
- Assigning **section-level** rules on the 7 original backend modules (`customer`, `quotation`, `vendor`, `contract`, `sales_order`, `purchase_order`, `sales_invoice`).
- Viewing `My workflow tasks`, updating task status, triggering `handoff`, and filtering notifications.

### Backend Changes Required to Complete Full Functionality
1. **Database Migration (`entity_section_tag_rules` & `record_edit_history`):**
   - Add `field_key VARCHAR(100) NOT NULL DEFAULT ''` and `enforcement_mode VARCHAR(16) NOT NULL DEFAULT 'warn'` to `entity_section_tag_rules`.
   - Change unique index on `entity_section_tag_rules` to `(entity_type, section_key, field_key, required_tag_id)`.
   - Add `field_key VARCHAR(100) NULL` to `record_edit_history`.
2. **Expand `sectionCatalog.ts`:**
   - Register all 27 modules and conditional sections (matching `workflowCatalogFallback.ts`) in `WorkflowEntityType` and `ENTITY_SECTIONS`, and return `tabKey`, `tabLabel`, `fields`, and `categoryLabels` from `GET /api/workflow/sections`.
3. **Update Rule & Permission Services (`sectionTagRules.ts`, `tagAccessService.ts`, `tagViolationService.ts`, `workflowTagController.ts`):**
   - Persist and return `fieldKey` and `enforcementMode` in `upsertSectionRule` / `listSectionRules`.
   - Return `fields: { ["sectionKey.fieldKey"]: { hasPermission, enforcementMode, requiredTagIds, requiredTagNames, isFieldOverride } }` and `enforcementMode` on `sections` in `GET /api/workflow/my-permissions`.
   - In `assertTagAccessForSave`: block with `403` when an affected rule has `enforcementMode === "strict"`.
   - In `checkAndLogTagViolations`: log `field_key` and notify tag members when a `warn` rule is overridden.
4. **Wire Controllers:**
   - Add `assertTagAccessForSave` (before save) and `runWorkflowAfterSave` (after save) to module controllers (starting with `jobNcrController.ts`, `quotationController.ts`, and then the remaining modules).
