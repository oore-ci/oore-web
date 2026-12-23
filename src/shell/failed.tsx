// What the page area shows when a screen could not be shown: the thing is not
// there, it is not for this person, or its answer did not come.
import { isOoreApiError } from '@oore/client/client'
import { useLocation } from '@solidjs/router'
import { cache } from '../data/cache'
import { links } from '../data/links'
import { Empty } from '../kit/section'

const FORBIDDEN = 403

/** A person who may not see a page is told so before it is asked for. */
export const NOT_YOURS = 'This page is for people who run Oore'

export function Failed(props: { cause: unknown; onRetry?: () => void }) {
  const location = useLocation()
  /** The daemon answered and said no; asking again changes nothing. */
  const refused = () =>
    isOoreApiError(props.cause) &&
    props.cause.status >= 400 &&
    props.cause.status < 500
  const why = () => {
    const { cause } = props
    if (isOoreApiError(cause) && cause.status === FORBIDDEN) return NOT_YOURS
    return cause instanceof Error
      ? // The daemon calls an app a project.
        cause.message.replace(/^Project\b/, 'App')
      : 'This page did not load'
  }
  const retry = () => {
    // Failed answers go back to "not asked yet", so the retry asks again.
    void cache.resetQueries({
      predicate: (query) => query.state.status === 'error',
    })
    props.onRetry?.()
  }
  return (
    <div class="page">
      <Empty
        title={why()}
        action={
          refused()
            ? { verb: 'Go back', href: links.listOf(location.pathname) }
            : { verb: 'Try again', onAct: retry }
        }
      />
    </div>
  )
}

export default function Barred() {
  return (
    <div class="page">
      <Empty title={NOT_YOURS} action={{ verb: 'Go back', href: '/' }} />
    </div>
  )
}
