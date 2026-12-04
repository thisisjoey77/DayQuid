# Working on DayQuid

- Start with [the architecture map](docs/architecture.md) for route ownership, state, and a payment traced from the Add button to MariaDB.
- Read [the API and storage contract](docs/backend.md) before changing accounts, ledger fields, or persistence. The root `server.py` is a Git-ignored editing copy. Production runs a separately maintained copy under Uvicorn on Lightsail.
- A calendar save sends the entire ledger. Keep the TypeScript types, older documents, Python models, and response checks compatible. Follow [the deployment sequence](DEPLOYMENT.md) for changes that affect stored fields.
- Use [the README](README.md) for setup. Run `node --test tests/*.test.cjs` for the existing tests and `npm run build` for the frontend production build.
