# Oore Web

The browser UI for [Oore](https://github.com/oore-ci/oore), built with
Solid 2.0, UI SDK parts and Solid Query. Read [DESIGN.md](DESIGN.md) before
changing a screen.

## Development

Use Bun 1.4.4 and Node 24. Demo mode runs without a daemon.

```sh
bun install --frozen-lockfile
make dev-demo       # the app on the demo dataset, port 3000
make dev-web        # against a daemon on 127.0.0.1:8787 (OORED_URL to change)
make lint-web test-web build-web   # lint, tests, build against the budget
```

`make validate` checks formatting, lint, tests and both builds. Production and
demo each write to `dist/`. Validation builds production last.

## Releases and history

Core still builds its bundled copy during the extraction. This repository
has no deployment credentials. Coordinate product changes with core until
the release workflow switches to a pinned revision.

The [original core revision](https://github.com/oore-ci/oore/commit/a5770a6f6740c311ceb2390aa2eff8f55c0c8cc4)
includes the earlier React app and the Solid rewrite. The import retains
both paths up to the [cutover](https://github.com/oore-ci/oore-web/commit/4cf3b08), then moves the current
app to this repository's root. Use `git log -- apps/web-next` to inspect
the rewrite, or `git log --follow -- src/kit/kit.css` to trace a file
through both moves.

## Layout

| Folder        | Holds                                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/kit`     | The fifteen parts and the one stylesheet: Page, Section, Row, Table, State, Button, Menu, Field, Tabs, Sheet, Confirm, Notice, Empty, Steps, Log. Values a row may hold: Bad, Mono, Copy, Qr. |
| `src/shell`   | The sidebar, search, and the Notice for a state that blocks the whole app.                                                                                                                    |
| `src/data`    | The session, the typed client, the query cache and live events. Server data comes from `@oore/client/solid-query`; wrap generated options in `scoped()` so keys carry the active instance.    |
| `src/screens` | One file per route. Built from the kit only.                                                                                                                                                  |
| `src/demo`    | The demo dataset and the request handlers that answer the API in the browser.                                                                                                                 |

Every control is a UI SDK component, wrapped by the kit; lint fails on a
native control or a hand-written widget role anywhere in `src`
(`kit/sdk-controls`). Look in `node_modules/@ui-sdk/solid/package.json` for
the component before drawing anything a person presses or types into.

`tools` holds the lint plugins and build check. The standalone server and
updater live in [core](https://github.com/oore-ci/oore/tree/master/tools/web).

## Demo mode

`VITE_DEMO_MODE=true` answers the API in the browser from `src/demo`; this is
what demo.oore.build runs. A change to a screen changes the demo data with it,
so the change shows there. The production build must not contain the dataset;
the build check looks.

## Solid 2.0 notes

- JSX types come from `@solidjs/web`. Props are never destructured.
- A query's `data` is async: read it under a `<Loading>` boundary.
- ARIA booleans are strings (`aria-pressed="true"`).
- UI SDK docs ship in `node_modules/@ui-sdk/solid/docs/llms.txt`, Solid's in
  `node_modules/solid-js/CHEATSHEET.md`.
