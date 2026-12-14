# Oore web

Use Bun and the root Makefile. Run `make validate` before handoff.
Read DESIGN.md and README.md before working on screens. Use the closed
Solid kit and its CSS tokens. Check light, dark and system appearance.
Changes to runtime dependencies require updating budget.json.

Keep this a browser-only application. Use @oore/client for the daemon API.
Keep demo data out of production. The server, updater, signing and deployment
live in oore-ci/oore. Never commit PR screenshots or generated dist files.
