// Sources: where Oore reads code from, and the form that connects one.
import type { Integration } from '@oore/client/models'
import { listIntegrationsOptions } from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createSignal, onSettled, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  signInTitle,
  sourceHost,
  sourceKindTitle,
  sourceLine,
  sourceName,
  sourceState,
  sourceTrouble,
  sourceWord,
} from '../data/sources'
import {
  Badge,
  Chip,
  Empty,
  Lines,
  Mono,
  Page,
  Table,
  useOverlays,
  type Column,
  When,
} from '../kit'
import { ConnectSource } from './connect-source'

const COLUMNS: [Column<Integration>, ...Array<Column<Integration>>] = [
  {
    title: 'Source',
    cell: (source) => (
      <Lines phone={{ under: [sourceTrouble(source)] }}>
        {sourceName(source)}
      </Lines>
    ),
    sort: (a, b) => sourceName(a).localeCompare(sourceName(b)),
  },
  {
    title: 'Status',
    keep: true,
    cell: (source) => (
      <Badge is={sourceState(source)} text={sourceWord(source)} />
    ),
  },
  {
    title: 'Problem',
    cut: true,
    grow: 1.5,
    has: (source) => sourceTrouble(source) !== undefined,
    cell: (source) => sourceTrouble(source) ?? '–',
  },
  {
    title: 'Provider',
    cell: (source) => <Chip>{sourceKindTitle(source)}</Chip>,
  },
  { title: 'Auth method', cell: signInTitle },
  {
    title: 'Host',
    cut: true,
    cell: (source) => <Mono>{sourceHost(source)}</Mono>,
  },
  {
    title: 'Updated',
    cell: (source) => <When at={source.updated_at} />,
    sort: (a, b) => a.updated_at - b.updated_at,
  },
]

export default function Sources() {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const [search, setSearch] = useSearchParams()
  const listed = useQuery(() =>
    scoped(
      listIntegrationsOptions({
        client: client(),
        query: { limit: 100, sort: 'name', direction: 'asc' },
      }),
    ),
  )
  const sources = () => listed.data?.integrations ?? []

  // GitHub sends people back here once the app is installed.
  onSettled(() => {
    if (search.github !== 'success') return
    overlays.notify('GitHub is connected')
    setSearch(
      { github: undefined, integration_id: undefined },
      { replace: true },
    )
  })

  const [connecting, setConnecting] = createSignal(false)

  return (
    <Page
      title="Git sources"
      action={{
        verb: 'Connect source',
        icon: 'plus',
        onAct: () => setConnecting(true),
      }}
    >
      <Show
        when={sources().length > 0}
        fallback={<Empty title="No sources yet" />}
      >
        <Table
          label="Sources"
          columns={COLUMNS}
          items={sources()}
          id={(source) => source.id}
          href={(source) => links.source(source.id)}
          find={{
            label: 'Search connected sources',
            text: (source) => `${sourceName(source)} ${sourceLine(source)}`,
          }}
          total={sources().length}
        />
      </Show>
      <ConnectSource
        open={connecting()}
        onClose={() => setConnecting(false)}
        onConnected={(source) => navigate(links.source(source.id))}
      />
    </Page>
  )
}
