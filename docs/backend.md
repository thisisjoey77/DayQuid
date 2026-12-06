# API and MariaDB

## Which backend am I editing?

Production runs FastAPI under Uvicorn on Amazon Lightsail. The root `server.py` on the maintainer's machine is a working copy for manually transferring changes to that host. [The ignore rule](../.gitignore) excludes it from Git, so a fresh clone contains the frontend API callers and these notes. The handlers below describe the inspected working copy. Confirm the active module and its contents on Lightsail before transferring changes. The deployed file can have a different name.

For frontend development, set `NEXT_PUBLIC_API_URL` to the intended API origin before starting Next.js or building it. The default is `http://localhost:8000`. The API's `CORS_ORIGINS` must include the frontend origin. Running `npm run dev` starts Next.js only. Pointing it at Lightsail sends real reads and writes there, including saves after edits or browser-only imports.

For a separate development API, use the Python setup in [README.md](../README.md), the matching backend source, and a MariaDB database with the required tables. `DB_PASSWORD` is required. The API environment also configures the host, database user, schema, CORS origins and Firebase Admin credentials. To release a backend change, transfer the edited source to the module the host's Uvicorn service imports and restart that service. A frontend build or Git push does not perform that step. Host paths and restart commands are specific to the Lightsail installation. See [deployment notes](../DEPLOYMENT.md) for the rollout order.

## HTTP contract

[api.ts](../lib/api.ts) sends requests to the configured origin, handles JSON and empty 204 responses, and turns FastAPI errors into `ApiError`. [auth.tsx](../lib/auth.tsx) observes the Firebase session and loads a local profile after email verification. The Firebase SDK manages browser authentication persistence. [repository.ts](../lib/repository.ts) owns calendar calls. Each `/me` route requires a bearer token. The HTTP helper gets the current ID token for the expected Firebase UID and retries a 401 once with a forced refresh. In `server.py`, Firebase Admin verifies the token and checks for revocation. A missing or false email verification claim returns 403 before database access. The API maps the UID to an active local user.

| Method and path | Handler in the local Python copy | Behavior |
| --- | --- | --- |
| GET `/health` | `health` | Returns `{"ok": true}`. This checks API responsiveness only. |
| GET `/auth/check-username?username=…` | `check_username` | Checks profile name availability for a verified user. |
| GET / PATCH `/me` | `me`, `update_me` | Reads the profile or updates username and names. Firebase handles password reset, password change and verified email changes. |
| PUT `/me/profile-setup` | `complete_profile_setup` | Saves the chosen username, first name, and optional last name for a newly provisioned user. A duplicate username returns 409. Retrying after success returns the completed profile. |
| DELETE `/me` | `delete_me` | Requires Firebase authentication within the last five minutes. Deletes the Firebase identity and MariaDB user. Foreign keys cascade to the user's calendars and data. |
| GET / PUT `/me/calendar/v3` | `get_calendar_snapshot`, `save_calendar_snapshot` | GET returns `{ version: 3, revision, data }`. An absent row returns revision 0 and null data. PUT accepts all five arrays plus the expected revision in the same envelope. It returns the accepted document and incremented revision. A competing insert or stale update returns 409. |
| GET / PUT `/me/calendar` | `get_calendar_data`, `outdated_calendar_writer` | The old GET remains available. Authenticated old PUTs return 428 before writing. |

## Lightsail schema

The maintainer supplied `SHOW CREATE TABLE` output for all five base tables in `MAIN_DB` on MariaDB 10.11.14. All five use InnoDB with the table default `utf8mb4_unicode_ci`. The following three tables appear in the local `server.py` SQL.

| Table | Confirmed schema | How the API uses it |
| --- | --- | --- |
| `users` | Auto-increment unsigned BIGINT primary key `id`. Unique keys `uq_users_username` and `uq_users_email`. Username is required, email is nullable, and `is_active` defaults to 1. | Migration 002 adds a unique, case-sensitive Firebase UID. First verified access links an unclaimed matching email or inserts a user, then resolves the default calendar in the same transaction. Legacy hashes stay on their rows. New rows use an unusable password marker for compatibility with the required column. Migration 003 adds `needs_profile_setup`, set for newly provisioned accounts and cleared when they finish the welcome form. Existing rows default to a completed profile. |
| `calendars` | Auto-increment unsigned BIGINT primary key `id`. Required `user_id` has a non-unique index and references `users.id` with `ON DELETE CASCADE`. Required `currency` defaults to `USD`. | A user can own multiple calendars. `default_calendar_id` selects the lowest ID, creating a calendar named `Main` when none exists. |
| `calendar_documents` | `calendar_id` is both the primary key and a foreign key to `calendars.id` with `ON DELETE CASCADE`. The required `data` column is `LONGTEXT` with `utf8mb4_bin` collation and a `CHECK (json_valid(data))` constraint. | A calendar can have zero or one document. The first PUT inserts it. Versioned updates match its primary key and revision. The release adds a BIGINT UNSIGNED revision column with default 1. The GET looks up that same key. |

All three definitions include `created_at` and `updated_at` with current-timestamp defaults and an automatic update on `updated_at`. The calendar PUT uses [the revision migration](../migrations/001-calendar-revision.sql) to enforce optimistic concurrency. The original Lightsail schema predates this column.

### Relational entries and tags

| Table | Fields and indexes | Foreign keys and delete behavior |
| --- | --- | --- |
| `entries` | Auto-increment unsigned BIGINT `id`, required `entry_date` (DATE) and `amount_cents` (signed BIGINT), and `note` (VARCHAR(500), default empty string). `ix_entries_calendar_date` indexes `(calendar_id, entry_date)`. Has creation and update timestamps. | Required `calendar_id` references `calendars.id` with `ON DELETE CASCADE`. Nullable `general_tag_id` and `specific_tag_id` each reference `tags.id` with `ON DELETE SET NULL`. Deleting a referenced tag preserves the entry and clears the corresponding reference. |
| `tags` | Auto-increment unsigned BIGINT `id`, `kind` restricted to `general` or `specific`, `name` (VARCHAR(50)), `font_color`, `bg_color`, `sort_order`, and `created_at`. The unique key `uq_tags_calendar_kind_name` makes names unique within each calendar and kind. | Required `calendar_id` references `calendars.id` with `ON DELETE CASCADE`. |

The inspected API issues no SQL against these two tables. For example, a $12.50 payment sent to `PUT /me/calendar` carries a numeric `amount` of `12.5` and string tag IDs inside the JSON document. The relational schema represents amounts in integer cents and tag references as numeric IDs. Removing a tag through the UI updates the JSON references in the browser before saving the document. Other consumers of the relational tables on Lightsail have not been verified. [Payment trace](architecture.md#feature-trace--add-a-payment-and-reload) · [Ledger store](../lib/store.tsx)

## Calendar document format

The TypeScript `Data` type and Python’s `CalendarData` describe the same five arrays. `general`, `specific`, and `context` hold tag definitions. Each record in `entries` or `subscriptions` references one category and one merchant by ID (empty string if unset) and any context IDs in an array. Subscriptions also hold an end date (empty string for open-ended) and dated plans with an amount and cadence. [Ledger types](../lib/store.tsx)

MariaDB checks JSON syntax. The Python models validate the document fields and supply defaults for older data. The browser normalizes older document shapes on load. Apply the revision migration separately when releasing the versioned API. [Browser migration](../lib/migrate.ts)

Payment IDs generated by the current frontend use the format
`payment-v1-<Unix milliseconds>-<random UUID>` for new manual entries and CSV
imports. Settings reads the time from that ID for **Date added** filtering.
The time comes from the adding device, and an imported batch shares its approval
time. Existing IDs are preserved and remain eligible for **Payment date**
filtering. Both formats fit the existing v3 ID field.

## Refresh the schema map

After a schema change, inspect the table list and definitions in the MariaDB monitor.

```sql
USE `MAIN_DB`;
SHOW FULL TABLES;
SHOW CREATE TABLE `users`\G
SHOW CREATE TABLE `calendars`\G
SHOW CREATE TABLE `calendar_documents`\G
SHOW CREATE TABLE `entries`\G
SHOW CREATE TABLE `tags`\G
```

Calendar API v3 reads v2 documents with optional tag metadata omitted. Categories can reference a root through `parent`. Archived definitions still resolve historical IDs. An absent `accent` retains the legacy calendar treatment. The server refuses v2 GETs and PUTs with 428. Saved view settings live in per-account browser storage.
