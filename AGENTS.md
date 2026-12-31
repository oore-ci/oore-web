# Oore web

The browser UI for Oore: Solid 2.0, UI SDK parts and Solid Query. Read
DESIGN.md and README.md before working on screens.

## Commands

| Task                       | Command                                              |
| -------------------------- | ---------------------------------------------------- |
| Install                    | `bun install --frozen-lockfile` (Bun 1.4.4, Node 24) |
| Demo data, no daemon       | `make dev-demo`                                      |
| Against a daemon           | `make dev-web`                                       |
| Daemon and UI together     | `make dev` (needs `../oore`)                         |
| Tests                      | `make test-web`. Plain `bun test` fails falsely      |
| Everything, before handoff | `make validate`                                      |

## Rules

- Use the closed Solid kit (`src/kit`) and its CSS tokens. Every control is a UI
  SDK component. Lint enforces it.
- Keep the current look. Check light, dark and system appearance, and a phone.
- One fact per table column (DESIGN.md, "Building a screen").
- Keep this a browser-only application. Use `@oore/client` for the daemon API.
- A change to a screen changes the demo data in `src/demo` with it. Keep demo
  data out of production.
- A UI pull request shows before and after pictures taken from the demo. Never
  commit screenshots or generated `dist` files.
- `budget.json` limits the runtime dependencies, first-paint script and
  stylesheet, and `make build-web` checks it. Update its list when a runtime
  dependency changes. Offset added weight rather than raising a size limit.
- The server, updater, signing and deployment live in karyalabs/oore, which ships
  the commit in its `tools/web.commit`.

`.claude/skills/change-a-screen` has the steps for a screen change.
