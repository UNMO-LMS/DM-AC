# Workflow Tags: how it works

A short overview for writing the user manual. It describes what users see and do, not how the system is built.

---

## 1. The idea in one paragraph

A **tag** is a team, such as *Sales*, *Estimating*, *Accounts* or *Quality*. Each tag holds people in **priority order** (#1, #2, …). An admin assigns tags to parts of a screen: the whole page, one container (card), or one field. When a record is saved and a tagged part still needs work, a **task** goes to the tag. The task appears in that person's **My Work**. People outside the tag are either **warned** or **locked out** when they try to edit that part.

Quotations are the first screen to support this.

---

## 2. Who can do what

| Role | Can do |
|---|---|
| **Director** | Everything. Can pass anyone's task, mark anyone's task done, and override the order inside a tag. |
| **Admin** | Set up tags and screens. Sees the **Everyone** view in My Work. Inside a tag, follows the tag's order like everyone else. |
| **Tag member** | Works on their own tasks. Can pass their tasks, and tasks of people **below** them in the tag, to someone else in the tag. |
| **Not in the tag** | Can view the tagged part. Editing it shows a warning (Warn) or is blocked (Lock). |

---

## 3. Setting up (Settings → Workflow Tags)

The page has three tabs.

### 3.1 Tags & Hierarchy
1. Create a tag and give it a name, for example *Quality Manager*.
2. Add people to the tag.
3. Drag them into priority order. #1 gets new work first.

One person can belong to several tags.

### 3.2 Screens
1. Pick a screen from the top bar. Quotation, Sale Order, Purchase Order and Contract Review are live; screens marked *Coming next* only show their layout.
2. The setup page looks like the real screen, with the same cards in the same places.
3. Click a card, a field, the **Summary** (line items), **BOM & Routing**, or **Email to customer**, and choose:
   - **Which tag(s)** own it.
   - **Warn**: outsiders see "Do you really want to edit?". If they continue, the change is saved and the tag is told who made it.
   - **Lock**: outsiders can only view.
4. A field rule beats a container rule, and a container rule beats a whole-page rule.

### 3.3 Edits Outside Tag
This is a log of every edit made by someone outside the tag: who made it, on which record, which part, and when. Use it to review warn-mode edits.

---

## 4. Using a tagged screen (example: a quotation)

- **Tag chips.** Each tagged card shows a small chip with the tag's name, such as *Estimating*. Hover over it to see:
  - the tag and its members, in priority order;
  - who holds the task now, and what is still missing;
  - whether the part is Warn or Lock.
- **Editing as a member.** Works as normal. Saving updates the task.
- **Editing as an outsider (Warn).** The first click into the part opens "Do you really want to edit?".
  - **Cancel** leaves it untouched.
  - **Edit anyway** lets them edit the rest of that part for the remainder of the visit, without asking again.
  - When they save, the edit is logged and the tag members are notified.
- **Editing as an outsider (Lock).** The part is read-only.
- **What counts as editing:** typing, choosing from a list, ticking boxes, adding or deleting rows, dragging rows into a new order, uploading files, and BOM & Routing changes.
- **What does not count:** opening or closing a card, switching tabs, following a link, and opening the BOM & Routing screen just to look.
- **Line items and BOM & Routing.** Clicking a line item opens its details. Those details belong to the **Summary** tag. The BOM & Routing screen has its own tag and asks separately.

### 4.1 Work the app tracks itself (Sales Order, Purchase Order, Contract Review)
Some parts are not a set of fields. The task closes on its own when the real work is done:

| Screen | Part | Task starts | Task closes when |
|---|---|---|---|
| Sale Order | **Jobs** | The order has lines | Every line has a job, or is fully covered from finished-goods stock |
| Sale Order | **Despatch Notes** | The order has lines | The whole order has shipped |
| Sale Order | **Certificates of Conformity** | The first despatch note exists | Every despatch note has its CoC |
| Purchase Order | **Status** | PO is Draft / Pending | Status moves to Ordered or later |
| Purchase Order | **Goods Receive (GRN)** | PO is Ordered | Every line is received |
| Contract Review | **Commercial / Production / Quality / Supply Chain** | The review exists | Every checklist question is answered and the review is accepted |
| Contract Review | **Final Approval** | The review exists | Approval date and approver are set |

- The task's "missing" line says exactly what is left, e.g. *Line 2: Bracket*, *CoC for DN-SO-11122-1*, *Nothing received yet: create a GRN*, *Accept the review*.
- Actions count as edits of their part: creating or changing a job, reserving stock, creating a despatch note or CoC, creating or editing a GRN. Outsiders are asked first (Warn) or stopped (Lock), and the tag is told.
- Changing a Purchase Order's status counts as editing **Status**, even though it sits inside the Details card.

### 4.2 Details copied from the customer
When anyone selects a customer, the customer's saved details (phone, email, contact, payment terms, billing address, shipping method, currency) always fill in, even if those fields belong to another tag.

- Those fields show an amber **From customer** badge.
- The owning tag, for example *Accounts*, gets a quick **"check these"** task in place of a "fill in" task.
- The member clicks **Confirm details**, on the screen or in My Work, and the task closes.

---

## 5. My Work (sidebar → My Work)

This is each person's to-do list.

- **Banner:** a greeting, how many tasks are waiting, and a ring showing how much of today's work is done.
- **At a glance:** In progress · Passed to you · To confirm (from customer) · Oldest waiting. Tasks waiting more than 3 days count as overdue.
- **Views:**
  - *Mine*: my tasks.
  - *My team*: everyone in my tags.
  - *Everyone*: admins and the Director only.
  - *Done*: finished tasks, which can be reopened.
- **Groups:** tasks are grouped by the part of the screen, such as *Billing Info* or *Summary*. Each group has its own icon and colour.
- **Each task row** shows:
  - the record, with the customer name;
  - a coloured edge for age: green = new, amber = 1–3 days, red = over 3 days;
  - the fields still missing;
  - who passed it to you, and their note.
  - Buttons: ▶ **Start** (marks it *In progress*), ✓ **Done** / **Confirm**, and **Open** (goes to the record).
- **Tasks close on their own** once the missing fields are filled in and saved.
- **Passing work on:**
  1. Tick tasks. Shift-click selects a range, and "Select first N" picks the oldest N.
  2. Click **Pass to…**.
  3. Choose a person from the same tag and add a note if you like.
  You can pass your own tasks and those of people below you. A box you can't tick shows why when you hover over it.

---

## 6. Where tasks also show up

| Place | What it shows |
|---|---|
| **Dashboard** | A **My Work** card: how many tasks are waiting, with counts by group (passed to you, overdue). Click a group to jump to it in My Work. |
| **Employee profile → Today's Task** | Workflow tasks alongside the person's other tasks for today. |
| **Notifications (bell)** | A new task, a task passed to you, and an edit made by someone outside your tag. |

---

## 7. Typical flow, start to finish

1. A salesperson creates a quotation and fills in the Details.
2. On save, a task goes to each tag whose part is not finished yet: *Estimating* for the Summary, *Accounts* for Billing. Each goes to the #1 person in that tag.
3. Chloe (Estimating) sees "Summary" in My Work, opens it, adds the line items and saves. Her task closes on its own.
4. Dan (Accounts) sees a "check these" task, because the billing details came from the customer. He opens it and clicks **Confirm details**.
5. Ben (Sales, not in Estimating) changes a quantity: he gets the warning, clicks **Edit anyway** and saves. Chloe is notified, and the edit appears under **Edits Outside Tag**.
6. Chloe is too busy, so she passes three tasks to the next person in her tag with a note.

---

## 8. Quick glossary

- **Tag:** a team of people in priority order.
- **Rule:** "this part of this screen belongs to this tag, with Warn or Lock".
- **Task:** one record × one tagged part, assigned to one person.
- **Warn / Lock:** what happens when someone outside the tag edits.
- **Pass:** hand a task to another person in the same tag.
- **From customer:** a value filled in automatically from the customer record, which the owning tag confirms.
