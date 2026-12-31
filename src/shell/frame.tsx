// What the frame does once it has been drawn: the way past the sidebar,
// where a page starts, whether the daemon is there, and how old the page is.
// It loads right after the first paint, so it is here before it is needed.
import { getMeOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  Show,
  untrack,
} from 'solid-js'
import { asOfSeconds } from '../data/as-of'
import { cache, scoped } from '../data/cache'
import { client } from '../data/client'
import { useLogos } from '../data/logos'
import { signInHref } from '../data/opening'
import {
  askAgain,
  asking,
  away,
  doubt,
  forgetReach,
  watchReach,
} from '../data/reach'
import { expiresKey, followSignIn, session, tokenKey } from '../data/session'
import { takeRole } from '../data/session-edit'
import { moment, nowSeconds } from '../data/time'
import { Notice, type Blocker } from '../kit/notice'
import { setAsOf } from '../kit/on-screen'
import { useOverlays } from '../kit/overlays'
import { useArrival } from './arrival'
import { useScroll } from './scroll'

// Their code has to be here when the server, which has it, is not.
export { Barred, Failed } from './failed'
export { default as RoutingProgress } from './routing-progress'

/** Nothing on the page waits for these, so they do not compete with it. */
const AHEAD_MS = 2000
/** Marks that they have landed, for `tools/browsers/settled.ts`. */
const AHEAD = 'oore-ahead'

/** Answers land in bursts; the page's age is read once after each. */
const REST_MS = 100

function useAge(): void {
  const [answered, setAnswered] = createSignal(0)
  onSettled(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = cache.getQueryCache().subscribe(({ type }) => {
      if (type === 'observerResultsUpdated') return
      clearTimeout(timer)
      timer = setTimeout(() => setAnswered((count) => count + 1), REST_MS)
    })
    return () => {
      clearTimeout(timer)
      stop()
    }
  })
  createEffect(
    () => {
      answered()
      const asked = cache
        .getQueryCache()
        .getAll()
        .filter((query) => query.isActive())
      const at = asOfSeconds(asked, away())
      return at === undefined ? undefined : `As of ${moment(at, nowSeconds())}`
    },
    (age) => {
      setAsOf(age)
    },
  )
}

/** A sign-in is written in several steps. */
const WRITTEN_MS = 100

/** Signing in or out in one tab is for all of them. */
function watchTabs(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const look = ({ key }: StorageEvent) => {
    const { id } = untrack(session).instance
    if (key !== null && key !== tokenKey(id) && key !== expiresKey(id)) return
    clearTimeout(timer)
    timer = setTimeout(() => untrack(followSignIn), WRITTEN_MS)
  }
  addEventListener('storage', look)
  return () => {
    clearTimeout(timer)
    removeEventListener('storage', look)
  }
}

export default function Frame() {
  const overlays = useOverlays()
  useScroll()
  const goToPage = useArrival()
  useAge()
  useLogos()
  onSettled(() => watchReach(() => overlays.notify('Oore is back')))
  // A toast, a question and the command bar have to open at once, also while
  // the server is away.
  onSettled(() => {
    const ahead = setTimeout(() => {
      void Promise.allSettled([
        import('../kit/overlay-host'),
        import('./keys-help'),
        import('./palette'),
      ]).then(() => performance.mark(AHEAD))
    }, AHEAD_MS)
    return () => clearTimeout(ahead)
  })
  // A memo: the session is also written when it stays the same person's.
  const signedInTo = createMemo(
    () => `${session().instance.id} ${session().token ?? ''}`,
  )
  // Whether anything was asked for as somebody: not so on the sign-in page.
  let wasSignedIn = untrack(session).token !== undefined
  createEffect(
    signedInTo,
    () => {
      forgetReach()
      if (!untrack(session).token) return
      // What the last session was refused, the next one may be told.
      if (wasSignedIn) askAgain()
      wasSignedIn = true
    },
    { defer: true },
  )
  onSettled(() => watchTabs())
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
  createEffect(
    () => {
      // An answer kept from an earlier page may be older than the sign-in.
      if (!me.isSuccess || me.dataUpdatedAt < performance.timeOrigin) {
        return undefined
      }
      // Read here, field by field: a new answer changes them in place.
      const { id, role } = me.data.user
      return { id, role }
    },
    (user) => {
      if (user) untrack(() => takeRole(user))
    },
  )
  return (
    <a
      class="skip"
      href="#page"
      onClick={(event) => {
        event.preventDefault()
        goToPage()
      }}
    >
      Skip to page
    </a>
  )
}

/** The one line over every page, for a state that blocks the whole app. */
export function Blocked() {
  const location = useLocation()
  const blocker = createMemo((): Blocker | undefined => {
    if (!session().token) {
      return {
        is: 'need',
        title: 'Signed out',
        action: {
          verb: 'Sign in',
          href: signInHref(
            `${location.pathname}${location.search}`,
            window.location.origin,
          ),
        },
      }
    }
    if (!away()) return undefined
    return {
      is: 'bad',
      title: `Can't reach ${new URL(session().instance.baseUrl).host}`,
      action: {
        verb: 'Try now',
        pending: asking(),
        onAct: () => void doubt(),
      },
    }
  })
  return <Show when={blocker()}>{(now) => <Notice blocker={now()} />}</Show>
}
