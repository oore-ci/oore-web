// What the open page is and what can be done on it, said by the Page part
// itself. The tab's title, the command bar and the recent list read it, so
// no screen has to tell them.
import { createSignal } from 'solid-js'
import { joinMeta } from '../data/words'

/** One thing the page offers, whether it is its button or in its menu. */
export interface PageAct {
  title: string
  run: () => void
  href?: string
}

export interface OnScreen {
  /** The thing itself: "#142", "FlutterShop". */
  name: string
  /** The page's heading, when it says more than the name. */
  title: string
  /** The app it belongs to, when it belongs to one. */
  app?: string
  /** Whose pages the way here goes through. */
  appId?: string
  /** How long is left, for the tab of a build that runs: "4m left". */
  progress?: string
  /** The way to it, for the bar over every page. */
  crumbs?: ReadonlyArray<{ title: string; href?: string }>
  /** What a pin of it opens, when that is more than its address. */
  keeps?: { title: string; href: string }
  /** A page about one thing, as opposed to a list everyone has a link to. */
  thing: boolean
  acts: () => Array<PageAct>
}

const [page, setPage] = createSignal<() => OnScreen>()

/** The open page. The last one stays until the next one is drawn. */
export const onScreen = (): OnScreen | undefined => page()?.()

/** A page hands over how to read it once, and is read from then on. */
export const putOnScreen = (read: () => OnScreen): void => {
  setPage(() => read)
}

/** How old the page is, when it could not be refreshed: "As of 14:05". */
export const [asOf, setAsOf] = createSignal<string>()

/** "62% · #142 · FlutterShop · Oore". */
export function tabTitle(page: OnScreen | undefined): string {
  return joinMeta(
    page?.progress,
    page?.name,
    page?.app === page?.name ? undefined : page?.app,
    'Oore',
  )
}
