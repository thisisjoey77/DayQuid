# Working on DayQuid

- Start with [the architecture map](docs/architecture.md) for route ownership, state, and a payment traced from the Add button to MariaDB.
- Read [the API and storage contract](docs/backend.md) before changing accounts, ledger fields, or persistence. The root `server.py` is a Git-ignored editing copy. Production runs a separately maintained copy under Uvicorn on Lightsail.
- A calendar save sends the entire ledger. Keep the TypeScript types, older documents, Python models, and response checks compatible. Follow [the deployment sequence](DEPLOYMENT.md) for changes that affect stored fields.
- Use [the README](README.md) for setup. Run `node --test tests/*.test.cjs` for the existing tests and `npm run build` for the frontend production build.
- Before changing the frontend, read and follow the [DayQuid design system](docs/design-system.md) for shared controls, geometry, navigation, and copy.
- For visual changes to Y2K (`y2k`), Frutiger Aero (`aero`), or Pulse (`pulse`), read [the theme brief](docs/theme-direction.md). Start with `app/themes.css` and `app/immersive-themes.css`. Review the populated month view at desktop and phone widths before extending a treatment to other screens.
