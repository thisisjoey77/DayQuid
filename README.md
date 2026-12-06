<div align="center">
  <img src="public/logo.webp" alt="DayQuid logo" width="112">

  # DayQuid

  **A calm, visual way to understand everyday spending.**

  Track payments by day, week, or month, organize them with flexible tags,
  and keep recurring subscriptions in view.

  [Features](#features) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Configuration](#configuration)
</div>

---

## Overview

DayQuid turns routine expense tracking into a clean calendar. Add an amount,
category, payee, context tags, and a note, then move between daily, weekly,
and monthly views as patterns become easier to see.

The app also keeps subscription plan history, reports recurring charges on
calendar totals, and exports a polished Excel workbook for a selected month.

## Features

- **Calendar-led tracking** — review spending by day, week, or month
- **Three-part organization** — categories, inline payees, and optional context tags
- **Subscription manager** — track recurring plans, billing cycles, start dates,
  end dates, and plan changes
- **Useful summaries** — see period totals and break spending down by category
- **Excel export** — download a formatted monthly workbook with payment details,
  category summaries, and tag validation
- **Display controls** — switch calendar tag density and appearance preferences
- **Accounts** — sign up, sign in, update a profile, change passwords, and delete
  an account
- **Secure persistence** — authenticated calendar data is stored by the API

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15, React 19, TypeScript |
| API | FastAPI, Pydantic |
| Database | MariaDB / MySQL |
| Authentication | Firebase Authentication (verified Email/Password) |
| Export | ExcelJS |

## Getting started

### Prerequisites

- Node.js 24.12+ and npm
- Python 3.10+
- MariaDB or MySQL
- A FastAPI-compatible Python environment

### Frontend

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### API

The API runs separately on Lightsail. The maintainer's local `server.py` is a
Git-ignored editing copy. To run a separate development API with that copy and
a provisioned database, configure its environment and start Uvicorn.

```bash
pip install -r requirements.txt
DB_PASSWORD=your-db-password \
  uvicorn server:app --reload --port 8000
```

## Configuration

### Frontend

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | DayQuid API base URL |

Enable Email/Password sign-in for the Firebase web app and supply its public configuration in `.env.local` or the frontend build environment.

```text
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

### API

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_HOST` | `localhost` | Database host |
| `DB_USER` | `accountapp` | Database user |
| `DB_PASSWORD` | — | Database password, required |
| `DB_NAME` | `MAIN_DB` | Database name |
| `GOOGLE_APPLICATION_CREDENTIALS` | `./firebase-service-account.json` locally | Firebase Admin key path. The Lightsail service uses `/home/ubuntu/firebase-service-account.json`. |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed frontend origins |

The API expects the account, calendar, and calendar-document tables used by
`server.py`. Back up the database before deployment and test API/front-end
changes together.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `node --test tests/*.test.cjs` | Run the Node test suite |

## Deployment

Build and deploy the frontend separately from the FastAPI service. Set
`NEXT_PUBLIC_API_URL` to the public API origin before building, and configure
database credentials and the Firebase Admin key path in the API environment.
Follow the [Firebase migration and Lightsail runbook](docs/firebase-deployment.md) for the authentication cutover.

See [the architecture map](docs/architecture.md) for file ownership and a
payment traced from the UI to MariaDB, [the backend contract](docs/backend.md)
for API routes and schema inspection, and [DEPLOYMENT.md](DEPLOYMENT.md) for
deployment and data-migration notes.

## Announcing a release

Add a new entry at the top of [the release notes](lib/releases.ts) for
user-visible releases that warrant a popup. Use the product version and a short
feature title, such as **Payment Inbox · v0.2.0**. Use a patch bump for fixes,
a minor bump for features, and a major bump for breaking releases. Keep the
announcement version unique and include a few highlights with the names users
will see in the app. The package version can be updated with
`npm version <version> --no-git-tag-version`.

The app opens the latest announcement after the calendar loads and remembers
dismissal per account in that browser. **What’s new** in the account menu
reopens it. Routine deploys with no new release entry leave the popup unchanged.
Release notes ship with the Vercel build. Dismissals stay in browser storage.

## Payment Inbox

Use **Import CSV** on the calendar with a Chase credit card or checking activity CSV.
The preview reads up to 500 transaction rows locally. It includes negative credit
card `Sale` rows using the transaction date and negative checking `DEBIT_CARD`
purchases using the posting date. The specific Tech Dining Panda Express descriptor
is also eligible when Chase labels it `MISC_DEBIT`. Review and approve the selected payments. **Undo last import** is available on the same calendar page until
you navigate away or reload. Undo keeps any imported payments edited after
approval and any payee labels created during the import.

Point the Vercel preview at a staging API and Firebase project before testing
saves. Refer to the [deployment runbook](DEPLOYMENT.md) for the staging save check.
