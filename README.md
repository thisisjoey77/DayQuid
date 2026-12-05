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
| Authentication | JWT and Argon2 |
| Export | ExcelJS |

## Getting started

### Prerequisites

- Node.js and npm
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
pip install fastapi uvicorn "pymysql" "pyjwt" "argon2-cffi" "pydantic[email]"
DB_PASSWORD=your-db-password JWT_SECRET=your-long-random-secret \
  uvicorn server:app --reload --port 8000
```

## Configuration

### Frontend

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | DayQuid API base URL |

### API

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_HOST` | `localhost` | Database host |
| `DB_USER` | `accountapp` | Database user |
| `DB_PASSWORD` | — | Database password, required |
| `DB_NAME` | `MAIN_DB` | Database name |
| `JWT_SECRET` | — | JWT signing secret, required |
| `JWT_DAYS` | `7` | Authentication token lifetime |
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
database credentials and `JWT_SECRET` only in the API environment.

See [the architecture map](docs/architecture.md) for file ownership and a
payment traced from the UI to MariaDB, [the backend contract](docs/backend.md)
for API routes and schema inspection, and [DEPLOYMENT.md](DEPLOYMENT.md) for
deployment and data-migration notes.
