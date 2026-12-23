// Shared wrapper for detail screens that read a required route parameter and
// suspend on a primary query before rendering their page.
import { useLocation, useParams } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { Show } from 'solid-js'
import { links } from '../data/links'
import { Empty, Page } from '../kit'

function LoadedDetail<Result>(props: {
  id: string
  ask: (id: string) => { data: Result }
  children: (data: () => NonNullable<Result>, id: () => string) => JSX.Element
}) {
  const location = useLocation()
  const asked = props.ask(props.id)
  return (
    <Show
      when={asked.data}
      fallback={
        <Page title="Not found">
          <Empty
            title="Nothing lives at this address"
            action={{
              verb: 'Go back',
              href: links.listOf(location.pathname),
            }}
          />
        </Page>
      }
    >
      {(detail) => props.children(detail, () => props.id)}
    </Show>
  )
}

export function DetailRoute<Result>(props: {
  param: string
  ask: (id: string) => { data: Result }
  children: (data: () => NonNullable<Result>, id: () => string) => JSX.Element
}) {
  const params = useParams()
  return (
    <Show when={params[props.param]} keyed>
      {(id) => (
        <LoadedDetail id={id} ask={props.ask}>
          {props.children}
        </LoadedDetail>
      )}
    </Show>
  )
}
