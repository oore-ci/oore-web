# Oore web design

How the web app looks and how a screen is built. The identity
(logo, colours, type, voice) is in `shared/brand/BRAND.md`. Decided in
[#1097](https://github.com/karyalabs/oore/issues/1097).

The look people knew from the first web app: a quiet grey sidebar, one white
panel with round corners beside it, DM Sans, burnt orange for the way forward,
and rows, tables and cards with a hairline around them. A redesign that asks
people to learn the product again has to be worth more than that.

## The frame

- The sidebar follows the work: Apps, Builds, Testers, Releases, Health. An
  app's tabs have the same names in the same order. A thing is set up where it
  is used: a store on Releases, Firebase on Health, a tester group on Testers.
  Settings keeps what no single step of the work owns.
- The sidebar is 256 wide: which Oore this is, the places, what a person
  pinned, their apps, the settings, and who is signed in. Every group but the
  places folds under its name. A row wears the logo of its app, and what can be
  done with it stands beside its name under a pointer, and always for a finger:
  pin or unpin, and a menu. A pinned app leaves the list of apps, and Apps
  leaves the places while its list is there. What the sidebar lists is chosen
  in the sidebar.
- Any page about one thing, and a narrowed list of builds, has a pin beside its
  name in the bar. It is never only in a menu.
- What belongs to a person is in the menu under their name: My notifications,
  and Preferences, which are how this browser looks. The two are not mixed. It can be shut to a rail of icons,
  where a name is a tooltip and a count a dot. Under 1024 it starts so. Each
  of the two widths keeps its own choice.
- The bar over the panel holds the way here, its pin, the bell and Search.
- A page is a title with what can be done, a line of facts under it, then
  tabs or sections. It stops at 1280 wide.
- What a page shows before its first answer has the shape of what comes, in
  its place: a table, a form or cards (`kit/pending.tsx`).
- A new page takes the focus to its heading, which is how a screen reader
  says where it is; a tab or a filter does not. The first stop of the Tab key
  is the way past the sidebar.
- When the daemon is away one line over every page says so and how old the
  page is: "As of 14:05" (`data/reach.ts`). The browser's own words, "Failed to
  fetch", are never shown (`shell/failure.ts`).
- The panel is what scrolls. A new page starts at its top; Back, Forward and a
  reload return to where it was left (`shell/scroll.tsx`). A tab or a filter
  does not move it.
- A build has a second column of details. It moves under the first on a
  narrow panel. A page with a wide table has none.
- Under 800 the sidebar is a bar of five places at the foot. "More" has the
  rest, in the sidebar's groups.

## The rules

1. A section is a heading over one card. A card never holds another card, and
   a hairline parts its rows. A number worth reading across a room gets a
   card of its own (`Stats`).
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
5. Orange is the one way forward and how far along something is. A state is a
   word on its own colour (`Badge`): green for done, blue for running, red for
   failed, amber for a person's turn, plain for the rest. A page has one
   orange button. A build that succeeded has none: its Re-run is plain, for
   running it again is not the way forward. An app wears its logo: the one a
   person uploaded, else the icon in its repository, else the picture of the
   repository or its owner. Without any, it is its first letters in grey,
   never a colour picked for it. A line in a `Graph` has one of the four
   `--line` colours, which hold for everyone's eyes and ignore the accent.
   Every colour is a token in `kit.css`; the
   kit test fails on any other.
6. Text is 14 pixels on a 20 pixel line, its second line 12 on 16. A page's
   title is 24.
7. At most three sections in a route or tab (`kit/max-sections`). Settings are
   one page of short sections under their own headings, however many. A page
   has one row of tabs, never a second under it. `Views` picks the rows of the
   list or the lines of the graph it stands beside, or the value of a setting,
   and never what page is open. `Filters` is for more than one at a time, each
   with how many there are; none pressed shows all.
8. Nothing renders empty: a section with no rows is not drawn, and a link in
   `shell/places.ts` arrives with its screen.
9. A budget, in `budget.json`: the runtime dependencies allowed, the script a
   first paint may download, the size of the one stylesheet.
   `tools/check-build.ts` fails the build that breaks it. Anything not needed
   for the first screen is its own chunk.
10. A drawing is data: a build's steps on their own time, a run of builds, a
    release's way to everyone, a value against its limit. Each mark links to
    what it stands for where it can, and has the same fact in text. Only
    `Chart` and `Graph` have a scale. The same measure of two platforms, or of
    several versions, is lines in one `Graph`: dashes are iPhone, and toggles
    pick what is drawn. Adoption has a colour for each channel (Stable, Beta,
    Alpha, Internal), whose line is its newest version, and one grey line for
    all other versions. Crashlytics comes before the stores' own numbers, and
    a number says whose it is where both are shown. Never a chart, a table or a
    section for each platform; a table has a column for it. `Figures` over a
    `Graph` pick the measure. A value against a limit is grey with the limit as a
    line, on one scale wherever two can be compared; only the number over its
    limit is red. No gradients.
11. Motion answers a hand or shows what runs, and nothing else. It uses the
    three times and one curve in `kit.css`, moves only `translate`, `scale`
    and `opacity`, and can be turned around midway. What a key starts, what is
    done all day (command bar, sort, search, changing page) and what is there
    on arrival never move.
12. A preference changes how much you see, never what is true. A person can
    set theme, accent, row height, time format, what the sidebar lists,
    single-key shortcuts and pins, on Preferences or where they show. Nobody can hide "Needs attention",
    recolour a state or reorder a screen. Preferences live in the browser
    (`src/data/look.ts`, `src/data/pins.ts`). An app's logo is not one: it is
    kept on the server and is the same for everyone.
13. Every action is in the command bar. It reads them from the open Page, so a
    screen does nothing for it. What starts elsewhere ("Invite user") is a
    verb in `shell/find-places.ts`. It never acts on a release itself. A key
    never does what no visible control does, and single keys are off inside a
    field.
14. The tab names the screen: thing, app, Oore. The Page part writes it. A
    thing that belongs to an app passes its `app`, and the way to it goes
    through that app: "NativePayments > Builds > #46".

15. What a drawing says to everybody is an icon button, with its words as its
    label and its tooltip: copy, edit, remove, details, refresh, close. Lint:
    `kit/icon-verbs`. A decision ("Approve"), the way forward and what no
    drawing says at once keep their words.
16. Code looks like code. A command, an address, a key or a line of YAML is in
    a `Copy` at the end of a row, a `Command` across its section or the `code`
    of a `Callout`: a box in mono, coloured by `lang`, with a clipboard at its
    end that turns into a tick. The `$` before a command is drawn and never
    copied. Code in a sentence sits between backticks (`Coded`). A blue
    option or a green string there says nothing about a state.

## Building a screen

- A table's column holds one fact, on one line. A state, when it happened and
  how often it passes are three columns; nothing is joined with a dot and
  nothing stands under it in small print. `Lines` has no second line but for a
  phone, where the other columns are gone. What only some rows have, a problem
  above all, is a column that is there while a row has it (`has`). What does
  not fit is on the thing's own page. Short facts are never cut: words of any
  length are (`cut`), and pointing at them says the rest.
- Buttons that act on a row where it stands are the table's `acts`, at its end;
  a phone has them under the row.
- Many things people look for are a `Table`: search over it once there are
  more than 12, columns that sort, 50 rows and then "Show more", the true total
  below. The address keeps all three, so Back finds the list as it was. As the
  panel narrows, columns go: a `spare` one first, those with `keep` last. A
  state is never cut. A few things to act on are `Row`s.
- A thing on its own is a `Page` with a badge beside its facts.
- A failed thing leads with why, in a `Callout`: its own words from the log,
  whether it is new, and the line to open. What an AI makes of it comes under
  that and never in its place (`src/data/why-failed.ts`).
- A crash has a page of its own under its app: what an AI made of it once
  somebody asked, then what one device reported, then its days. The call that is
  blamed is red and calls that are not the app's are dim. What it recorded about
  a person is there only for who may run builds, and never goes to an AI.
- A moving thing leads with how long is left. Its bar is never full before it
  is over, and its end stays on the page of who watched it, said once.
- A `Log` keeps its step and lines in the address, and follows what is written
  until its reader scrolls up.
- What is on its way keeps the room it will need: a bar in a cell, lines of
  text in a card (`Coming`).
- A second line is the place, then the fact, with a dot between: "App Store ·
  fix it in App Store Connect". A title is one sentence with its app first and
  no colon: "InternalAdmin is over the crash limit".
- Nothing there is said in bare words, with at most one button and no box. A
  thing that does not exist is the title itself: "App not found".
- What did not load is said in words, with `Try again`: an unknown is never
  drawn as none, and never as fine (`data/answer.ts`).
- Home, the bell and the wall read one list (`data/needs.ts`), most harm
  first: a stopped release, a store limit, what expires this week, builds,
  what waits for a person, the rest. One trouble in four apps is one row.
  Home and the bell list all of it, never "8 more".
- The bell is news, Home is the state. Opening the bell takes its dot away,
  and each notice can be cleared, one or all. A cleared one comes back only
  when something new happened: another failed build, or the same trouble after
  it was over (`data/notices.ts`). Clearing never takes trouble off Home.
- Rows do not move under a hand. A list that changes while a pointer moves
  waits for it to rest (`data/hand.ts`), and a row keeps its place after its
  own button was pressed. A button that goes leaves the focus to the row that
  took its place (`stayNear`).
- Forms are a `Sheet` of `Field`s. The cursor starts in the first one. A
  destructive action asks through `Confirm`, which says what will be lost; its
  button is red (`danger`) where that cannot be taken back.
- A `select` or `checks` field with more than 12 options is a box to type in,
  by itself. An option that is an `app` wears its icon there.
- A warning that must be read before acting is the page's amber state line.
- Sentences live in `src/data`, next to the rule that decides when they show,
  so they can be tested. A screen holds labels.
- Phones: a row is its mark, its words, a short end and one button. Words
  wrap instead of being cut; a drawing, a second button or a long end drops
  under them. A table keeps its name and its state, and `Lines` says under
  them what the lost columns said (`phone`): a build its commit and its time.
  Under 360 pixels what a row says at its end stands under its words. What a
  finger presses is 40 pixels high or more, also where it is drawn smaller.
- A code is drawn only where a phone can open it: `PhoneCode`. After Install
  the row says what the phone does next (`data/phone-code.ts`).
- A number that is not there says why: too few users, not read yet, or the
  store's own refusal. One kept from before a failed read says how old it is.
  Two periods are compared only with ten builds in each, and a list that stops
  short says so.
- A version is judged by its own row: its share of people, and 7 days of
  crashes and ANRs. One that under 10% of people have is grey, and no version
  is red: the limit is Google's for the whole app over 28 days.
- What an older daemon does not send is not drawn, and what it cannot be asked
  is asked the old way (`src/data/either.ts`), with the same answer.
- People are named, never shown by email (`src/data/people.ts`). Who may not
  look a name up reads one made of the address, not the address.
- A list is every item or says how many it leaves out. All apps come from
  `useEveryApp`, all accounts from `useEveryUser`. What has not loaded is said
  so, and never drawn as "No apps".
- Who may not do a thing does not see its button. A page that is not for a
  role says so in one line (`shell/failed.tsx`).
- A form refuses beside the field that is wrong and puts the cursor there: a
  rule in `src/data` returns the field and the words, and `sheet.stopped` shows
  them. It keeps what was typed, and asks before it throws that away: a `Sheet`
  by itself, a page that is `unsaved`, or `useUnsaved` in a tab; leaving the
  tab asks as well.
- What an action did is one line at the foot of the window. It names the thing.
- Labels are the words developers know from GitHub, GitLab, Vercel and the
  stores: Triggers, Concurrency, Timeout, Retention, Artifacts, Distribution,
  Adoption, Dry run, Activity, Enable and Disable. A setting is named, not
  described: "Retention", never "How long files stay".
- What a page is for is a button on it. The `…` menu holds what is rare or
  cannot be undone, and never one safe thing alone.
- A setting is on the page of what it changes: builds are paused on Runners.
- Shared things and an app's own are one table with a filter, not two tabs.
- One word for one thing: a build has `Succeeded`, a test `passed`, a store is
  asked by `Check now`, a form is kept by `Save`, what builds is a `Runner`,
  the lowest role is `Tester`.
- A time is written by `data/time.ts` and shown by `When` or a row's `at`: how
  long ago for a month, then its date, with a year where it is not this one.
  It is on the 24 hour clock, and hovering gives the exact time and its zone.
- A store release is red when it is stopped or refused, amber when a person
  holds it, green when it is live (`kit/track.tsx`). On its own page its steps
  are named, and the one where it stopped is hollow. In a list only a share of
  people has a bar, always filled: red when halted, grey when paused. A review
  is its badge and a sentence. Over its limit, a rollout that goes on is red
  in its crash rate alone.
- What the store refused leads with the way to the store. The same build again
  is the second choice. What stops a rollout is never the orange button.
- Raising and halting name the store and track, the share, the time it stood there and the crash
  rate against its limit. Their words are in `src/data/release-decisions.ts`,
  and say only what `releases.rs` in the daemon does.

## Adding to the kit

A screen that cannot be built from the kit is a reason to change the kit, in
its own change: add the part, add its name to `kit.test.js`, and say in the
pull request why the existing parts were not enough. Field kinds still to
come, with the first screen that needs it: multi.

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
preload that was cut short as a failure until it is closed. A page being left
does not reload itself for what was cut short (`index.html`).

Chunks have no names, only a hash: their names alone cost a first paint more
than a kilobyte. `bunx vite build --sourcemap` says what is in one.
