// What the page area shows when a screen could not be shown: the thing is not
// there, it is not for this person, or its answer did not come.
import { isOoreApiError } from '@oore/client/client'
import { useLocation } from '@solidjs/router'
import { createEffect, onSettled } from 'solid-js'
import { cache } from '../data/cache'
import { links } from '../data/links'
import { away } from '../data/reach'
import { session } from '../data/session'
import type { Act } from '../kit/button'
import { putOnScreen } from '../kit/on-screen'
import { Empty } from '../kit/section'
import { failure, NOT_YOURS } from './failure'
import { placesFor } from './places'

/** One thing says which list it is missing from: "Apps". */
function wayTo(path: string) {
  const href = links.listOf(path)
  const place = placesFor('owner').find((each) => each.href === href)
  return href === '/' || !place ? undefined : [place]
}

/** It has a name like any page: in the tab, in the way here and over it. */
function Told(props: { title: string; says?: string; action: Act }) {
  const location = useLocation()
  onSettled(() =>
    putOnScreen(() => ({
      name: props.title,
      title: props.title,
      thing: false,
      crumbs: wayTo(location.pathname),
      acts: () => [],
    })),
  )
  return (
    <div class="page">
      <header class="lede">
        <h1 tabindex="-1">{props.title}</h1>
      </header>
      <Empty title={props.says} action={props.action} />
    </div>
  )
}

export function Failed(props: { cause: unknown; onRetry?: () => void }) {
  const location = useLocation()
  const what = () => {
    const { cause } = props
    return failure(
      cause instanceof Error ? cause.message : '',
      isOoreApiError(cause) ? cause.status : undefined,
      location.pathname,
      session().role,
    )
  }
  // What a developer needs of it, as the page does not say it.
  onSettled(() => {
    if (!isOoreApiError(props.cause)) console.error(props.cause)
  })
  const retry = () => {
    // The page's own code did not come: after an update it has a new name.
    if (what().code) {
      window.location.reload()
      return
    }
    // Failed answers go back to "not asked yet", so the retry asks again.
    void cache.resetQueries({
      predicate: (query) => query.state.status === 'error',
    })
    props.onRetry?.()
  }
  // It may have been missed while the server was away and be there by now.
  // The page itself reloads for that, once the server answers (index.html).
  onSettled(() => {
    if (what().code) dispatchEvent(new Event('vite:preloadError'))
  })
  // Nobody has to press anything once the daemon is back.
  let gone = false
  createEffect(away, (now) => {
    if (gone && !now) retry()
    gone = now
  })
  return (
    <Told
      title={what().title}
      says={what().says}
      action={
        what().refused
          ? { verb: 'Go back', href: links.listOf(location.pathname) }
          : { verb: 'Try again', onAct: retry }
      }
    />
  )
}

export function Barred() {
  const location = useLocation()
  return (
    <Told
      title={failure('', undefined, location.pathname, session().role).title}
      says={NOT_YOURS}
      action={{ verb: 'Go home', href: '/' }}
    />
  )
}
