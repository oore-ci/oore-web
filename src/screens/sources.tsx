// Sources: where Oore reads code from, and the form that connects one.
import type { Integration } from '@oore/client/models'
import {
  getExternalAccessNetworkSettingsOptions,
  getInstancePreferencesOptions,
  listIntegrationsOptions,
} from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { onSettled, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { leaveFor } from '../data/leaving'
import { links } from '../data/links'
import { session } from '../data/session'
import { useSourceActions } from '../data/source-actions'
import {
  endpoints,
  gitlabBody,
  KINDS,
  newSource,
  SIGN_INS,
  signInTitle,
  sourceError,
  sourceHost,
  sourceKind,
  sourceKindTitle,
  sourceLine,
  sourceName,
  sourceState,
  sourceTrouble,
  sourceWord,
  type SourceEdit,
} from '../data/sources'
import {
  Badge,
  Chip,
  Copy,
  Empty,
  Field,
  Lines,
  Mono,
  Page,
  Row,
  Sheet,
  Table,
  useOverlays,
  type Column,
  When,
} from '../kit'
import { useSheetDraft } from './screen-helpers'

const COLUMNS: [Column<Integration>, ...Array<Column<Integration>>] = [
  {
    title: 'Source',
    cell: sourceName,
    sort: (a, b) => sourceName(a).localeCompare(sourceName(b)),
  },
  {
    title: 'Status',
    keep: true,
    cell: (source) => (
      <Lines sub={sourceTrouble(source)}>
        <Badge is={sourceState(source)} text={sourceWord(source)} />
      </Lines>
    ),
  },
  {
    title: 'Provider',
    cell: (source) => <Chip>{sourceKindTitle(source)}</Chip>,
  },
  { title: 'Signs in with', cell: signInTitle },
  { title: 'Host', cell: (source) => <Mono>{sourceHost(source)}</Mono> },
  {
    title: 'Updated',
    cell: (source) => <When at={source.updated_at} />,
    sort: (a, b) => a.updated_at - b.updated_at,
  },
]

export default function Sources() {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const actions = useSourceActions()
  const [search, setSearch] = useSearchParams()
  const listed = useQuery(() =>
    scoped(
      listIntegrationsOptions({
        client: client(),
        query: { limit: 100, sort: 'name', direction: 'asc' },
      }),
    ),
  )
  const preferences = useQuery(() =>
    optional(getInstancePreferencesOptions({ client: client() })),
  )
  const network = useQuery(() =>
    optional(getExternalAccessNetworkSettingsOptions({ client: client() })),
  )
  const remote = () =>
    answer(preferences)?.preferences.runtime_mode === 'remote'
  const urls = () =>
    endpoints(answer(network)?.settings.public_url, session().instance.baseUrl)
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

  const sheet = useSheetDraft<SourceEdit>(
    actions.github,
    actions.gitlab,
    actions.folder,
  )
  const edit = sheet.draft
  const asked = () => {
    const kind = edit()?.kind
    if (kind === 'github') return actions.github
    return kind === 'gitlab' ? actions.gitlab : actions.folder
  }
  const open = () => sheet.open(newSource('github'))
  const connect = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(sourceError(now, remote()))) return
    try {
      if (now.kind === 'github') {
        const said = await actions.github.mutate({
          webhook_url: urls().githubWebhook,
          redirect_url: `${location.origin}${links.sources()}`,
        })
        leaveFor(said.create_url)
        return
      }
      if (now.kind === 'gitlab') {
        const said = await actions.gitlab.mutate(gitlabBody(now))
        sheet.closeAnd(() => navigate(links.source(said.integration.id)))
        return
      }
      await actions.folder.mutate({
        repository_path: now.path.trim(),
        display_name: now.name.trim() || undefined,
      })
      sheet.close()
      overlays.notify(`${now.name.trim() || now.path.trim()} added`)
    } catch {
      // The sheet stays open and says so.
    }
  }

  return (
    <Page
      title="Sources"
      action={{
        verb: 'Connect',
        says: 'Connect source',
        icon: 'plus',
        onAct: open,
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
      <Sheet
        open={sheet.isOpen()}
        title="Connect source"
        verb={
          sheet.draft()?.kind === 'github' ? 'Continue on GitHub' : 'Connect'
        }
        pending={asked().isPending}
        error={sheet.error(asked(), 'Could not connect the source')}
        onClose={sheet.close}
        onDone={() => void connect()}
      >
        <Field
          kind="select"
          label="Kind"
          value={sheet.draft()?.kind ?? 'github'}
          options={KINDS}
          error={sheet.wrong('kind')}
          onChange={(next) => {
            const kind = sourceKind(next)
            if (kind) sheet.patch({ kind })
          }}
        />
        <Show when={sheet.draft()?.kind === 'gitlab'}>
          <Field
            kind="text"
            label="Host"
            value={sheet.draft()?.host ?? ''}
            error={sheet.wrong('host')}
            onChange={sheet.field('host')}
          />
          <Field
            kind="select"
            label="Sign in with"
            value={sheet.draft()?.signIn ?? 'personal_token'}
            options={SIGN_INS}
            onChange={sheet.field('signIn')}
          />
          <Show
            when={sheet.draft()?.signIn === 'oauth_app'}
            fallback={
              <Field
                kind="secret"
                label="Access token"
                value={sheet.draft()?.token ?? ''}
                error={sheet.wrong('token')}
                onChange={sheet.field('token')}
              />
            }
          >
            <Row title="Callback URL">
              <Copy value={urls().gitlabCallback} label="Callback URL" />
            </Row>
            <Field
              kind="code"
              label="Application ID"
              value={sheet.draft()?.clientId ?? ''}
              error={sheet.wrong('clientId')}
              onChange={sheet.field('clientId')}
            />
            <Field
              kind="secret"
              label="Secret"
              value={sheet.draft()?.clientSecret ?? ''}
              error={sheet.wrong('clientSecret')}
              onChange={sheet.field('clientSecret')}
            />
          </Show>
        </Show>
        <Show when={sheet.draft()?.kind === 'local_git'}>
          <Field
            kind="code"
            label="Folder"
            placeholder="/Users/you/code/app"
            value={sheet.draft()?.path ?? ''}
            error={sheet.wrong('path')}
            onChange={sheet.field('path')}
          />
          <Field
            kind="text"
            label="Name"
            value={sheet.draft()?.name ?? ''}
            onChange={sheet.field('name')}
          />
        </Show>
      </Sheet>
    </Page>
  )
}
