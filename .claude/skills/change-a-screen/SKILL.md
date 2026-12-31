---
name: change-a-screen
description: Add or change a screen in the Oore web app, including demo data, checks and the pictures for the pull request.
---

# Change a screen

1. Read `DESIGN.md`. Build from `src/kit` in `src/screens`; screens write no
   `class`, `style` or HTML element other than a link.
2. Get data with `@oore/client/solid-query`, wrapped in `scoped()` (`src/data`).
3. Update `src/demo` so the change shows realistically on the demo.
4. Add a new screen to `tools/tour/views.ts`. The "Before and after" workflow
   takes the pictures on pull requests that touch screens.
5. `make validate`. It runs formatting, lint, tests and both builds.
6. Look at it with `make dev-demo`: light, dark, and a narrow window.
7. Put before and after pictures in the pull request. Do not commit them.

If the change needs a new API field, make the API change in karyalabs/oore first
and try it here with `make preview-sdk` and `make check-web-preview`.
