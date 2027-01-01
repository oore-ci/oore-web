// One source: whether Oore can read it, the repositories it offers, and
// the ways to repair or disconnect it.
import type { IntegrationRepository } from '@oore/client/models'
import {
  getExternalAccessNetworkSettingsOptions,
  getIntegrationOptions,
  listRepositoriesOptions,
} from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQueries, useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { leaveFor } from '../data/leaving'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { session } from '../data/session'
import { useSourceActions } from '../data/source-actions'
import {
  endpoints,
  manage,
  needsAuthorization,
  sourceLine,
  sourceName,
  sourceState,
  sourceTrouble,
  tokenSaid,
} from '../data/sources'
import { ago, nowSeconds } from '../data/time'
import {
  ActButton,
  Chip,
  Copy,
  Field,
  Menu,
  Page,
  Row,
  Section,
  Sheet,
  useOverlays,
  type Act,
  type Fact,
  type MenuItem,
} from '../kit'
import { AddApp } from './add-app'
import { DetailRoute } from './detail-route'
import { useActionRunner, usePagedList, useSheetDraft } from './screen-helpers'
import { ShowMoreRow } from './show-more'

const SHOWN = 50

function useSourceData(id: string) {
  const found = useQuery(() =>
    scoped(getIntegrationOptions({ client: client(), path: { id } })),
  )
  // A broken source cannot list its repositories; the page still opens.
  const { pages, more } = usePagedList()
  const listed = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) =>
      optional(
        listRepositoriesOptions({
          client: client(),
          path: { id },
          query: { limit: SHOWN, offset: page * SHOWN },
        }),
      ),
    ),
  }))
  const network = useQuery(() =>
    optional(getExternalAccessNetworkSettingsOptions({ client: client() })),
  )
  const data = createMemo(() => {
    const foundData = found.data
    return foundData
      ? {
          found: foundData,
          repositories: () =>
            listed.flatMap((page, index) =>
              index === 0 || page.isSuccess
                ? (answer(page)?.repositories ?? [])
                : [],
            ),
          pending: () =>
            listed.some((page, index) => index > 0 && page.isPending),
          more,
          publicUrl: () => answer(network)?.settings.public_url,
        }
      : undefined
  })
  return {
    get data() {
      return data()
    },
  }
}

type SourceData = NonNullable<ReturnType<typeof useSourceData>['data']>

function SourcePage(props: { data: SourceData }) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useSourceActions()
  const [search, setSearch] = useSearchParams()
  const found = () => props.data.found
  const source = () => found().integration
  const gitlab = () => source().provider === 'gitlab'
  const token = () => gitlab() && source().auth_mode === 'personal_token'
  const repositories = () => props.data.repositories()

  // GitLab and GitHub send people back here once they have said yes.
  onSettled(() => {
    if (search.gitlab !== 'success' && search.installed !== 'true') return
    overlays.notify(`${sourceName(source())} is connected`)
    setSearch(
      { gitlab: undefined, installed: undefined, integration_id: undefined },
      { replace: true },
    )
  })

  const facts = (): Array<Fact> => {
    const lastWebhook = found().last_webhook_at
    return [
      { label: 'Repositories', value: found().repository_count },
      ...(lastWebhook
        ? [
            {
              label: 'Last event',
              value: ago(nowSeconds() - lastWebhook),
            },
          ]
        : []),
    ]
  }

  const adds = can(session().role, 'projects:write')
  const [adding, setAdding] = createSignal<IntegrationRepository>()
  const sheet = useSheetDraft<{ token: string }>(actions.replace)
  /** A webhook secret is shown once, right after it is made. */
  const [hook, setHook] = createSignal<{ name: string; secret: string }>()

  const openToken = () => sheet.open({ token: '' })

  const authorize = async () => {
    await runner.run(
      async () => {
        const said = await actions.authorize.mutate({
          integration_id: source().id,
          redirect_url: location.href,
        })
        leaveFor(said.authorize_url)
      },
      { failed: 'Could not start the authorization' },
    )
  }
  const sync = () =>
    runner.run(() => actions.sync.mutate(source().id), {
      done: 'Repositories are up to date',
      failed: 'Could not sync the repositories',
    })
  const check = () =>
    runner.run(() => actions.check.mutate(source().id), {
      describe: (said) => tokenSaid(said.status),
      failed: 'Could not check the token',
    })
  const replace = async () => {
    const typed = sheet.draft()?.token.trim()
    if (!typed) return sheet.refuse('token', 'Paste the new token')
    await sheet.submit(
      () => actions.replace.mutate({ id: source().id, token: typed }),
      (said) => overlays.notify(tokenSaid(said.status)),
    )
  }
  const disconnect = () =>
    runner.confirmAndRun(
      {
        title: `Disconnect ${sourceName(source())}?`,
        consequence: 'Apps that read code from it stop building.',
        verb: 'Disconnect',
      },
      async () => {
        await actions.disconnect.mutate(source().id)
        navigate(links.sources())
      },
      { failed: 'Could not disconnect the source' },
    )
  const newHook = async (repository: IntegrationRepository) => {
    const said = await runner.confirmAndRun(
      {
        title: `New webhook secret for ${repository.full_name}?`,
        consequence: 'The secret it has now stops working.',
        verb: 'Create secret',
      },
      () => actions.webhook.mutate(repository.id),
      { failed: 'Could not create the secret' },
    )
    if (said)
      setHook({ name: repository.full_name, secret: said.webhook_secret })
  }

  const lead = (): Act | undefined => {
    if (needsAuthorization(source())) {
      return {
        verb: 'Authorize GitLab',
        pending: actions.authorize.isPending,
        onAct: () => void authorize(),
      }
    }
    if (token() && source().status === 'error') {
      return { verb: 'Replace token', onAct: openToken }
    }
    return source().provider === 'local_git'
      ? undefined
      : {
          verb: 'Sync repositories',
          icon: 'again',
          pending: actions.sync.isPending,
          onAct: () => void sync(),
        }
  }
  const menu = (): Array<MenuItem> => {
    const items: Array<MenuItem> = []
    if (token()) {
      if (source().status !== 'error') {
        items.push({ title: 'Replace token', onAct: openToken })
      }
    }
    const provider = manage(source(), found().installation_count)
    if (provider) {
      items.push({
        title: provider.title,
        onAct: () => void window.open(provider.href, '_blank', 'noopener'),
      })
    }
    items.push({ title: 'Disconnect', onAct: () => void disconnect() })
    return items
  }
  const checking = (): Act | undefined =>
    token()
      ? {
          verb: 'Check token',
          pending: actions.check.isPending,
          onAct: () => void check(),
        }
      : undefined
  const trouble = () => sourceTrouble(source())

  return (
    <Page
      title={sourceName(source())}
      crumbs={[{ title: 'Git sources', href: links.sources() }]}
      meta={sourceLine(source())}
      state={
        trouble()
          ? { is: sourceState(source()), text: trouble() ?? '' }
          : undefined
      }
      facts={facts()}
      action={lead()}
      other={checking()}
      menu={menu()}
    >
      <Show when={hook()}>
        {(made) => (
          <Section
            title={`Webhook for ${made().name}`}
            action={{ verb: 'Done', onAct: () => setHook(undefined) }}
          >
            <Row title="URL">
              <Copy
                value={
                  endpoints(props.data.publicUrl(), session().instance.baseUrl)
                    .gitlabWebhook
                }
                label="URL"
              />
            </Row>
            <Row state="need" title="Secret token">
              <Copy value={made().secret} label="Secret" />
            </Row>
          </Section>
        )}
      </Show>
      <Show when={repositories().length > 0}>
        <Section title="Repositories" count={found().repository_count}>
          <For each={repositories()} keyed={(repository) => repository.id}>
            {(repository) => (
              <Row
                title={repository().full_name}
                meta={repository().default_branch ?? undefined}
              >
                <Show when={repository().is_private}>
                  <Chip>Private</Chip>
                </Show>
                <Show when={adds}>
                  <ActButton
                    act={{
                      verb: 'Add app',
                      onAct: () => setAdding(repository()),
                    }}
                  />
                </Show>
                <Show when={gitlab()}>
                  <Menu
                    label={`${repository().full_name} actions`}
                    items={[
                      {
                        title: 'New webhook secret',
                        onAct: () => void newHook(repository()),
                      },
                    ]}
                  />
                </Show>
              </Row>
            )}
          </For>
          <ShowMoreRow
            shown={repositories().length}
            total={found().repository_count}
            pending={props.data.pending()}
            onMore={props.data.more}
          />
        </Section>
      </Show>
      <AddApp
        open={adding() !== undefined}
        repository={adding()}
        onClose={() => setAdding(undefined)}
      />
      <Sheet
        open={sheet.isOpen()}
        title="Replace token"
        verb="Save"
        pending={actions.replace.isPending}
        error={sheet.error(actions.replace, 'Could not save the token')}
        onClose={sheet.close}
        onDone={() => void replace()}
      >
        <Field
          kind="secret"
          label="Access token"
          value={sheet.draft()?.token ?? ''}
          error={sheet.wrong('token')}
          onChange={sheet.field('token')}
        />
      </Sheet>
    </Page>
  )
}

export default function SourceScreen() {
  return (
    <DetailRoute param="integrationId" ask={useSourceData}>
      {(data) => <SourcePage data={data()} />}
    </DetailRoute>
  )
}
