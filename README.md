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

### Work with a local daemon

With [core](https://github.com/oore-ci/oore) checked out at `../oore`,
run `make dev` here to start the daemon and Vite together. Set
`CORE_DIR=../core` if your checkout has a different name. `make web-status`
shows how this checkout compares with the pin used for releases.

For an API change, refresh the schema with `make gen-openapi` in core.
Then run `make preview-sdk` and `make check-web-preview` here. To develop
against a running daemon, use `make dev-web-preview`. The preview uses your
live source files and an isolated client installation. Keep the published
SDK in the committed manifest and lockfile. See the
[core guide](https://github.com/oore-ci/oore/blob/master/CONTRIBUTING.md#working-across-core-and-web)
for using a CI artifact and coordinating the two PRs.

## Releases and history

Core builds the exact web commit in `tools/web.commit` at each release tag.
After validation on `main`, core's sync workflow proposes new revisions in
a rolling PR. The release includes a new revision once the pin is merged.
This repository has no deployment credentials.

The [original core revision](https://github.com/oore-ci/oore/commit/a5770a6f6740c311ceb2390aa2eff8f55c0c8cc4)
includes the earlier React app and the Solid rewrite. The import retains
both paths up to the [cutover](https://github.com/oore-ci/oore-web/commit/4cf3b08), then moves the current
app to this repository's root. Use `git log -- apps/web-next` to inspect
the rewrite, or `git log --follow -- src/kit/kit.css` to trace a file
through both moves.

## Layout

| Folder        | Holds                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/kit`     | The seventeen parts and the one stylesheet: Page, Section, Row, Table, State, Button, Menu, Field, Tabs, Sheet, Confirm, Notice, Empty, Steps, Log, Strip, Meter. Values a row may hold: Bad, Mono, Copy, Qr. |
| `src/shell`   | The sidebar, search, and the Notice for a state that blocks the whole app.                                                                                                                                    |
| `src/data`    | The session, the typed client, the query cache and live events. Server data comes from `@oore/client/solid-query`; wrap generated options in `scoped()` so keys carry the active instance.                    |
| `src/screens` | One file per route. Built from the kit only.                                                                                                                                                                  |
| `src/demo`    | The demo dataset and the request handlers that answer the API in the browser.                                                                                                                                 |

Every control is a UI SDK component, wrapped by the kit; lint fails on a
native control or a hand-written widget role anywhere in `src`
(`kit/sdk-controls`). Look in `node_modules/@ui-sdk/solid/package.json` for
the component before drawing anything a person presses or types into.

`tools` holds the lint plugins, the build check and the before and after
tour. CI runs the tour on every pull request that touches a screen: add a
new screen to `tools/tour/views.ts` and open the page, or one picture for each
view, from the run's summary. The standalone server and updater live in [core](https://github.com/oore-ci/oore/tree/master/tools/web).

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
