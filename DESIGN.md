# Oore web design

How the web app looks and how a screen is built. The identity
(logo, colours, type, voice) is in `shared/brand/BRAND.md`. Decided in
[#1097](https://github.com/oore-ci/oore/issues/1097).

A dense developer tool, like the ones a Mac developer has open all day: a
sidebar, a list, the thing that is open and what is known about it, side by
side. Greys and hairlines carry the layout. Colour reports state, or says
what is selected.

## The frame

| Column  | Width | Holds                                             |
| ------- | ----- | ------------------------------------------------- |
| Sidebar | 224   | Places, the apps with how each is doing, machines |
| List    | 356   | Rows under bands: a day, a state                  |
| Detail  | rest  | One thing: what happened, then its steps and log  |
| Facts   | 248   | Name and value pairs, files, runs, stores         |

Every column starts with a 46 pixel bar on one line across the window. Under
1280 pixels the facts move into the detail, under its first words. Under 1024
the sidebar is icons. Under 800 there is one column and a tab bar, and what
is open covers the list. On very wide windows the page stops at
1840, so a row's end stays near its start.

A list never stands beside a blank: where the address names nothing, the
first row opens. On a phone the list is the page.

## The rules

1. Columns and hairlines are the only containers. There is no card, panel or
   well; the only filled block is a log.
2. Screens write no `class`, no `style` and no HTML element except a link.
   Lint: `kit/no-class`, `kit/kit-only`.
3. The kit is closed. `src/kit/kit.test.js` pins its exports. Every control in
   it is a UI SDK component (`@ui-sdk/solid`): a press is its `Button`, a text
   box its `Input`, a label its `FieldLabel` or `Label`, and so on. Nothing in
   the app writes a native `<button>`, `<input>`, `<label>` or other control,
   or a widget `role` by hand (`kit/sdk-controls`). Plain elements are for
   what the SDK has no component for: links, the table, state marks.
4. No helper text. No part has a hint, description or subtitle prop, and a
   string of more than eight words fails lint (`kit/no-prose`), outside a
   confirm's consequence and an empty line.
5. Blue is what is selected, the one way forward and what runs now. Red is
   what failed, and stays small: a badge, a bar, a line of a log, a few
   words. Amber waits for a person. Green is quiet. Buttons are never red.
   An app's own colours are on its icon and nowhere else. Every colour is a
   token in `kit.css`; the kit test fails on any other.
6. Text is 13 pixels on a 20 pixel line, its second line 12 on 17. Titles are
   20 at most. A row is 54 pixels, a step 27, a band 28. Air is not a
   decoration: a taller row has to say more.
7. At most three sections in a route or tab (`kit/max-sections`).
8. Nothing renders empty: a section with no rows is not drawn, and a link in
   `shell/places.ts` arrives with its screen.
9. A budget, in `budget.json`: the runtime dependencies allowed, the script a
   first paint may download, the size of the one stylesheet.
   `tools/check-build.ts` fails the build that breaks it. Anything not needed
   for the first screen is its own chunk.
10. A drawing is data: a build's steps on their own time, a run of builds, a
    release's way to everyone, a value against its limit. Each mark links to
    what it stands for where it can, and has the same fact in text. No axes,
    legends or gradients, and nothing moves except what is running.
11. A preference changes how much you see, never what is true. A person can
    set theme, accent, row height, time format, what the sidebar lists,
    single-key shortcuts, pins and an app's icon. Nobody can hide "Needs
    you", recolour a state or reorder a screen. Preferences live in the
    browser (`src/data/look.ts`, `src/data/pins.ts`, `src/data/covers.ts`).
12. Every action is in the command bar. It reads them from the open Page, so a
    screen does nothing for it. A key never does what no visible control
    does, and single keys are off inside a field.
13. The tab names the screen: thing, app, Oore. The Page part writes it.

## Building a screen

- Many things of one kind are a `Browse`: `Item`s in `Group`s, with the open
  one as its child route. A thing on its own is a `Page`: a title that says
  how it stands, `Section`s of `Row`s, and `facts` and `side` for the column
  beside it.
- A failed thing leads with why. A moving thing leads with how long is left.
- A second line is a phrase with commas: "#147 Android Release, 5m left".
- Forms are a `Sheet` of `Field`s. A destructive action asks through
  `Confirm`, which says what will be lost.
- A warning that must be read before acting is the page's amber state line.
- Sentences live in `src/data`, next to the rule that decides when they show,
  so they can be tested. A screen holds labels.
- Light, dark and system appearance all work; every colour is a token.
- Phones: a row is its mark, its words, a short end and one button. Words
  wrap instead of being cut; a drawing, a second button or a long end drops
  under them. A build stays two lines. The tab bar has five places at most,
  and a page inside another has an arrow back.
- People are named, never shown by email, wherever the names may be read
  (`src/data/people.ts`). Who may not do a thing does not see its button, and
  a page that is not for a role says so in one line (`shell/failed.tsx`).
- A form refuses beside the field that is wrong, and keeps what was typed. It
  asks before it throws that away.
- What an action did is one line at the foot of the window. It names the thing.
- A store release is red when it is stopped or refused, amber when a person
  holds it, green when it is live (`kit/track.tsx`).

## Adding to the kit

A screen that cannot be built from the kit is a reason to change the kit, in
its own change: add the part, add its name to `kit.test.js`, and say in the
pull request why the existing parts were not enough. Field kinds still to
come, each with the first screen that needs it: multi and dates.

## Checking a change

Run the demo (`make dev-demo`) and walk the changed screen on a desktop and a
phone width, in light and dark, with the browser console open: Solid's
development warnings are bugs. `make validate-frontend` runs the lint rules,
the tests and the build check.

A pull request is also taken through Chromium, WebKit and Firefox: every page
at seven sizes from 320 to 3440 wide, then what people do most
(`tools/browsers`). A new page goes in `pages.ts`, a new flow in `tasks.ts`.
Here, with one browser: `node tools/browsers/browsers.ts <demo build> chromium`,
with `CHROME` naming the program.

Safari is asked for no script ahead of time (`vite.config.ts`): it keeps a
preload that was cut short as a failure until it is closed.

Chunks have no names, only a hash: their names alone cost a first paint more
than a kilobyte. `bunx vite build --sourcemap` says what is in one.
