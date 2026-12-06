# DayQuid tag reform and migration plan

Proposed rollout, December 5, 2026. The first user-facing milestone is being able to record a payment to a new payee directly from the calendar. An existing user should be able to open the release and recognize every label, color, transaction and total before trying any new feature. [Original design discussion](https://chatgpt.com/c/6b148103-3378-83e9-b5be-b390696d7e17)

## Implementation status

Phases 2 and 3 are implemented locally for the v3 API. Organize is available at the existing tags bookmark. Users can nest categories, pin payees, archive labels and review individual payment and subscription changes. Undo is available on the same organization page until the next ledger edit. Subscription reclassification covers its full plan history.

Calendar views can filter by category, payee and tag together, choose a starting summary grouping and choose the color source for the minimal calendar. Named views are stored per account on the current browser. Custom transaction properties and workspace presets remain feedback-driven follow-ups. [Release sequence](../DEPLOYMENT.md)

## Product decisions

Use an editable category to answer “What did I spend on?”, an optional payee to answer “Who received the money?”, and zero or more tags for occasions, people or projects. A $15 dinner could be Food, paid to Antico Pizza, tagged Date. Someone who budgets for dates can still make Date their primary category. The default guides new users. The ledger owner decides what their categories mean.

The discussion's pinned-merchant idea solves the one-off entry problem if typing a name is enough. Give each payee one stable ID so search and reporting include even a single visit. Rank suggestions by recent or frequent use and let users pin favorites later. A repeat visit should bring the payee closer to the top without prompting the user to manage it. The hierarchy proposal solves a different problem, distinguishing Food from Food / Restaurant. Test inline entry before adding that choice. Keep flexible multi-select for tags so the sidebar can answer both “How much was food?” and “How much did dates cost?”

| Existing data | First release | Later, at the user's request |
| --- | --- | --- |
| Category definitions and `general` references | Keep IDs, names, order and both colors. Display a blank reference as Uncategorized. Keep an explicit Other category distinct. | Add a child or reorganize selected entries. |
| Merchant definitions and `specific` references | Display them as payees. Keep every ID, spelling and existing calendar treatment, including Restaurant and Vending. | Pin, restyle, archive or review a reclassification. |
| Context definitions and `context[]` references | Keep the multi-select and historical membership. A Date category and a Date tag remain independent. | Create tags inline and review duplicate merges. |
| Subscriptions | Resolve the same category, payee and tag IDs. Preserve end dates and every dated plan. | Preview the effect on historical and future derived charges before changing a subscription's classification. |

## Phase 0 — Prove an existing ledger survives

Before this release, DayQuid saved the entire calendar JSON document. A successful load scheduled a PUT even if the user only views the calendar. The previous browser migration reconstructed the top-level object, and the previous API serialized the fields its Python models recognized. A new field can disappear on the next save from an older tab. A failed response check can warn the browser after the database has already accepted a replacement. The separate relational tag and entry tables are outside this save path. [Architecture](architecture.md) · [API and storage contract](backend.md) · [Repository checks](../lib/repository.ts)

1. Build synthetic fixtures for a pre-context ledger, today's full ledger, a local-storage-only account, a deliberately empty remote ledger and a new account. Include custom colors, both uses of Date, Restaurant, blank fields, identical names with different IDs, a missing tag reference, multiple contexts and an ended subscription with plan changes. Use fixed dates for reports.
2. Run the fixtures through a separate API and MariaDB. Compare the stored document before and after opening, editing one note, saving, reloading and repeating. Check IDs, labels, colors, amounts, dates, notes, tag membership and plan history by value. Compare calendar visuals, summary totals including scheduled charges, and the manual-payment rows and totals in the monthly Excel export. A second normalization should produce the same result. Seed starter categories only when both remote and legacy local data are absent.
3. Make an ordinary remote load read-only until the first edit. Retain a deliberate first save for legacy browser import, with a create-only precondition on the absent remote document. Keep the local copy until a complete read-back confirms the import. A failed GET must block initialization and autosave. An ambiguous save result must be reconciled before retrying.
4. Before enabling a new stored field, add two separate server checks. Require a client that understands the active document format, and require the revision it last read. Enforce both inside the save path before replacement, with an atomic revision comparison. Apply the same principle to first creation. Require the new client to confirm API support before its first write, even when GET returns null. Extend the TypeScript types, browser migration, Python models and repository round-trip checks together for every new field. A version inside the submitted JSON alone cannot protect an upgraded document. On a conflict, keep the local draft and offer review against the latest calendar.

**Exit test.** Leave an old tab open, save from the new client, then let the old tab autosave. Its request must be rejected before the stored JSON changes. Race two current tabs from the same revision and verify exactly one write succeeds and the other retains its draft. Rehearse recovery from a response lost after commit. These checks apply to initialization, explicit edits and retries.

## Phase 1 — Make quick entry work for a one-off payee

The calendar already supplies the date, and the form already accepts an amount with category, merchant, tags and note empty. The friction is that a named payee must already exist in the picker. [Entry form](../components/Entries.tsx) · [Calendar date selection](../components/Calendar.tsx)

- First ship a searchable Payee field using the existing `specific` ID and directory. Offer “Use Antico Pizza” when the user types a new name. Create the directory record and its payment together on submit. Canceling an edit creates neither. Support the same lookup in subscription creation and editing. Update sidebar, calendar, management and export wording together.
- Reuse an explicitly selected ID. Use name matching for suggestions and handle ambiguous matches by showing the choices. Preserve distinct historical IDs. Respect the current API limits of 50 characters per name and 500 definitions per kind. At capacity, preserve the draft and offer an existing payee or an explicit blank choice. Review a higher limit against large-document save times before broad rollout. These limits come from the local Python editing copy and need verification on Lightsail.
- Treat accent visibility as optional payee metadata once the Phase 0 checks are active. An absent setting on an existing payee retains its current appearance. A newly entered ordinary payee can omit the accent while still appearing in reports. Keep this as a separate release from autocomplete so the picker can be tested against today's document shape.
- Derive category suggestions from the user's history. Offer choices for mixed-use payees and respect an explicit category or clear action. Use editable starter categories for new accounts. Preserve a quick keyboard path with the calendar date already selected.

**Exit test.** Compare entry times for an unknown cash purchase, a first visit to a café and a repeat purchase in both interfaces. The first two should work entirely from the calendar. Confirm one-off payees appear in search, totals and Excel after reload. Check consecutive entries so a previous payee is never silently attached to the next amount-only purchase. Test the 501st payee and a canceled edit.

## Phase 2 — Add organization and reviewed cleanup

Introduce an optional parent ID on category definitions. A payment or subscription still references one category ID. Existing categories start as roots. One picker accepts Food or Food / Restaurant, children inherit the parent's color by default, and the Food rollup counts each transaction once. Tag totals can overlap. Validate parent references and enforce two levels, including when moving or archiving a parent.

Evolve the Tags page into Organize, keep existing bookmarks working, and add payee pinning, usage counts, archiving and merge previews. Archived values remain resolvable on historical entries and exports. Offer inline tag creation. A cleanup such as moving selected Restaurant payments to Food / Restaurant must preview the affected entries, existing categories, payee treatment, subscriptions and report changes. Apply only the confirmed selections against the previewed revision. Record the previous assignments for undo.

**Exit test.** A user who skips cleanup sees the same historical totals. In a reviewed cleanup, only the selected classifications and their report groups change. Reconcile the grand total and test undo, parent-only entries, archived payees and overlapping tags.

## Phase 3 — Build customizable views

Use the stabilized fields for saved filters, calendar color choices and alternate groupings. A Date view can span Food, Transportation and Gifts without recategorizing a single payment. Use feedback on those views to decide whether custom properties and workspace presets earn their added complexity. Give each future stored feature its own compatibility and round-trip tests.

## Production rollout and recovery

1. Confirm which module Uvicorn runs on Lightsail and compare its models and save handler with the local editing copy. Verify a backup by restoring it to a separate database. Exercise the old client, the new client and both API versions there. A client pointed at Lightsail can write simply by loading a ledger. [Deployment sequence](../DEPLOYMENT.md)
2. For a document-format change, block calendar writes at the service, deploy the compatible API first, then the frontend. Keep the old-client rejection in effect when writes reopen. Verify existing accounts can read legacy data, an incompatible client cannot write, and a pilot account can save and reload every new field through the real persistence path. Expand only after the pilot passes the Phase 0 comparisons.
3. If validation fails, pause affected writes and preserve the current documents and revisions. Disable the feature while keeping a reader and writer that understand fields already stored. Compare affected calendars with snapshots and reconcile legitimate edits made since backup before restoring an individual calendar. Re-run the same reload and totals checks before reopening writes.
