// Every app's releases: what is on its way, what is stopped, and what
// everyone has, with the one you are on open beside it.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { isStopped, liveReleases, movingReleases } from '../data/releases'
import { Browse, Empty, Group, Views } from '../kit'
import { ReleaseItem } from './items'
import { useNarrowTo, useOpenFirst } from './open-first'
import { useTabParam } from './screen-helpers'

const MOST = 200
const SHOWS = ['all', 'moving', 'live'] as const

function Releases(props: { title: string; releases: Array<Release> }) {
  return (
    <Show when={props.releases.length > 0}>
      <Group title={props.title}>
        <For each={props.releases} keyed={(release) => release.id}>
          {(release) => <ReleaseItem release={release()} />}
        </For>
      </Group>
    </Show>
  )
}

export default function ReleasesScreen(props: { children?: JSX.Element }) {
  const location = useLocation()
  const [show] = useTabParam(SHOWS, 'all', 'show')
  const narrow = useNarrowTo(links.releases())
  const listed = useQuery(() =>
    scoped(listReleasesOptions({ client: client(), query: { limit: MOST } })),
  )
  const every = () => listed.data?.releases ?? []
  const all = createMemo(() =>
    show() === 'live' ? [] : movingReleases(every()),
  )
  const stopped = createMemo(() => all().filter(isStopped))
  const moving = createMemo(() => all().filter((each) => !isStopped(each)))
  const live = createMemo(() =>
    show() === 'moving' ? [] : liveReleases(every()),
  )
  const open = () => location.pathname !== links.releases()
  useOpenFirst(open, () => {
    const first = stopped()[0] ?? moving()[0] ?? live()[0]
    return first && links.beside(location, links.release(first.id))
  })
  return (
    <Browse
      title="Releases"
      href={`${links.releases()}${links.narrowed(location)}`}
      open={open()}
      views={
        <Views
          label="Which releases"
          value={show()}
          onChange={(id) => narrow([['show', id === 'all' ? undefined : id]])}
          options={[
            { id: 'all', title: 'All' },
            { id: 'moving', title: 'Moving' },
            { id: 'live', title: 'Live' },
          ]}
        />
      }
      list={
        <Show
          when={all().length + live().length > 0}
          fallback={<Empty title="No releases yet" />}
        >
          <Releases title="Stopped" releases={stopped()} />
          <Releases title="On the way" releases={moving()} />
          <Releases title="Live" releases={live()} />
        </Show>
      }
    >
      {props.children}
    </Browse>
  )
}
