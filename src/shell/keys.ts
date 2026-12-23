// Single keys, for people who would rather not reach for the pointer. A key
// only does what something on the page also does, and none of them act while
// someone types or has something open.
import type { UserRole } from '@oore/client/models'
import { placesFor, wallFor } from './places'

const LETTERS = new Map([
  ['/', 'h'],
  ['/apps', 'a'],
  ['/builds', 'b'],
  ['/releases', 'r'],
  ['/insights', 'i'],
  ['/wall', 'w'],
])

/** The letter after `g` for each place this person's sidebar has. */
export function lettersFor(role: UserRole | undefined) {
  return [...placesFor(role), ...wallFor(role)].flatMap((place) => {
    const key = LETTERS.get(place.href)
    return key ? [{ key, ...place }] : []
  })
}

/** How long `g` waits for the letter that says where to. */
const WAIT_MS = 1200

export interface KeyActs {
  /** Whether single keys are on. */
  on: () => boolean
  role: () => UserRole | undefined
  go: (href: string) => void
  find: () => void
  help: () => void
}

const TYPING =
  'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="menu"], [role="slider"]'
const OPEN = '[role="dialog"], [role="alertdialog"], [role="menu"]'

/** Whether this press belongs to a field, a menu or something open. */
export function isTaken(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey) return true
  if (event.altKey || event.isComposing) return true
  if (event.target instanceof Element && event.target.closest(TYPING)) {
    return true
  }
  return document.querySelector(OPEN) !== null
}

const shown = (selector: string) =>
  [...document.querySelectorAll<HTMLAnchorElement>(selector)].filter((link) =>
    link.checkVisibility(),
  )

/** What opens beside its list. A row that leads elsewhere waits for Enter. */
const BESIDE = /^\/(?:inbox|builds|releases|approvals)\//

/** The row `by` away from the one at `now`, within the list. */
function near(
  rows: ReadonlyArray<HTMLAnchorElement>,
  now: number,
  by: 1 | -1,
): HTMLAnchorElement | undefined {
  const next = now === -1 ? (by === 1 ? 0 : rows.length - 1) : now + by
  return rows[Math.max(0, Math.min(rows.length - 1, next))]
}

/**
 * Opens the next or previous thing of the list beside it. On a page without
 * such a list, moves the focus among its rows.
 */
function step(by: 1 | -1, acts: KeyActs): void {
  const items = shown('.main .items .item a.t')
  if (items.length > 0) {
    // From the open row; or from a focused one that opens somewhere else.
    const at = items.findIndex(
      (row) =>
        row === document.activeElement &&
        !BESIDE.test(row.getAttribute('href') ?? ''),
    )
    const now =
      at === -1 ? items.findIndex((row) => row.ariaCurrent === 'true') : at
    const item = near(items, now, by)
    item?.focus({ preventScroll: true })
    item?.scrollIntoView({ block: 'nearest' })
    const href = item?.getAttribute('href')
    if (href && BESIDE.test(href) && item?.ariaCurrent !== 'true') {
      acts.go(href)
    }
    return
  }
  const rows = shown('.main .row > .cell > a.t, .main .tbl a.t')
  const row = near(
    rows,
    rows.findIndex((each) => each === document.activeElement),
    by,
  )
  row?.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'nearest' })
}

/** Follows the page's own link to a neighbour, when it has one. */
function turn(rel: 'prev' | 'next', acts: KeyActs): void {
  const link = document.querySelector<HTMLAnchorElement>(`.main a[rel=${rel}]`)
  const href = link?.getAttribute('href')
  if (href) acts.go(href)
}

export function listenForKeys(acts: KeyActs): () => void {
  let going = 0
  const press = (event: KeyboardEvent) => {
    if (!acts.on() || isTaken(event)) return
    if (going && performance.now() - going < WAIT_MS) {
      going = 0
      const to = lettersFor(acts.role()).find(
        (letter) => letter.key === event.key,
      )
      if (!to) return
      event.preventDefault()
      acts.go(to.href)
      return
    }
    going = 0
    switch (event.key) {
      case 'g':
        going = performance.now()
        break
      case 'j':
        step(1, acts)
        break
      case 'k':
        step(-1, acts)
        break
      case '[':
        turn('prev', acts)
        break
      case ']':
        turn('next', acts)
        break
      case '/':
        acts.find()
        break
      case '?':
        acts.help()
        break
      default:
        return
    }
    event.preventDefault()
  }
  addEventListener('keydown', press)
  return () => removeEventListener('keydown', press)
}
