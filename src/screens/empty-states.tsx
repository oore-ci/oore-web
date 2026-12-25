import { links } from '../data/links'
import { Empty } from '../kit'

/** An answer that did not come. */
export function Unread(props: { title: string; onRetry: () => void }) {
  return (
    <Empty
      title={props.title}
      action={{ verb: 'Try again', onAct: () => props.onRetry() }}
    />
  )
}

/** `projectId`: the app this person may connect a store for. */
export function NoStore(props: { projectId: string | undefined }) {
  return (
    <Empty
      title="No store is connected"
      action={
        props.projectId === undefined
          ? undefined
          : { verb: 'Connect a store', href: links.appStores(props.projectId) }
      }
    />
  )
}
