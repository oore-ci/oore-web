// API tokens: what tools and scripts sign in with. A new token's value is
// shown once, right after it is made.
import type { ApiTokenSummary } from '@oore/client/models'
import { listApiTokensOptions } from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, onSettled, Show } from 'solid-js'
import { answer } from '../data/answer'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { usePeople } from '../data/people'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { useTokenActions } from '../data/token-actions'
import {
  ABILITIES,
  abilitiesLine,
  asksLine,
  canAskFirst,
  EXPIRIES,
  newToken,
  runnerToken,
  sortedTokens,
  tokenBody,
  tokenLife,
  tokenReach,
  tokenRole,
  tokenRoles,
  tokenWord,
  works,
  type TokenEdit,
} from '../data/tokens'
import { useEveryApp } from '../data/use-every-app'
import { useEveryUser } from '../data/use-every-user'
import { isService, userName } from '../data/users'
import {
  Badge,
  Copy,
  Empty,
  Field,
  Lines,
  Mono,
  Page,
  Row,
  Section,
  Sheet,
  Table,
  type Column,
  When,
} from '../kit'
import { useActionRunner, useAskedToAdd, useSheetDraft } from './screen-helpers'

const MOST = 100
/** Reading is what every token can do, so it never asks first. */
const ASKING = ABILITIES.filter(({ id }) => canAskFirst(id))

export default function ApiTokens() {
  const runner = useActionRunner()
  const actions = useTokenActions()
  const people = usePeople()
  const own = () => session().role
  const admin = () => seesEveryApp(own())
  const listed = useQuery(() =>
    scoped(listApiTokensOptions({ client: client(), query: { limit: MOST } })),
  )
  const apps = useEveryApp()
  const everyApp = () =>
    (apps.isSuccess ? answer(apps) : undefined)?.projects ?? []
  // Only admins may list accounts, so only they offer a service account.
  const accounts = useEveryUser(admin)
  const services = createMemo(() =>
    ((accounts.isSuccess ? answer(accounts) : undefined)?.users ?? []).filter(
      (user) => isService(user) && user.status !== 'disabled',
    ),
  )
  const tokens = createMemo(() => sortedTokens(listed.data?.tokens ?? []))

  const sheet = useSheetDraft<TokenEdit>(actions.create)
  const edit = sheet.draft
  const [made, setMade] = createSignal<{ name: string; value: string }>()
  const roles = () => {
    const account = services().find((user) => user.id === edit()?.actsAs)
    return tokenRoles(own(), account?.role)
  }

  const asking = () =>
    ASKING.filter((ability) => (edit()?.abilities ?? []).includes(ability.id))

  const open = () =>
    sheet.open(newToken(own() === 'qa_viewer' ? 'qa_viewer' : 'developer'))
  // Runners sends people here for the token its setup asks for.
  const [search, setSearch] = useSearchParams<{ for?: string }>()
  onSettled(() => {
    if (search.for !== 'runner' || !admin()) return
    sheet.open(runnerToken())
    setSearch({ for: undefined }, { replace: true })
  })
  useAskedToAdd(open)
  const create = async () => {
    const now = edit()
    if (!now) return
    if (now.name.trim() === '') return sheet.refuse('name', 'Name the token')
    await sheet.submit(
      () => actions.create.mutate(tokenBody(now, nowSeconds())),
      (token) => setMade({ name: token.name, value: token.token }),
    )
  }
  const revoke = (token: ApiTokenSummary) =>
    runner.confirmAndRun(
      {
        title: `Revoke ${token.name}?`,
        consequence: 'Anything using it loses access at once.',
        verb: 'Revoke',
        danger: true,
      },
      () => actions.revoke.mutate(token.id),
      {
        done: `${token.name} is revoked`,
        failed: 'Could not revoke the token',
      },
    )

  const columns: [Column<ApiTokenSummary>, ...Array<Column<ApiTokenSummary>>] =
    [
      {
        title: 'Name',
        grow: 2,
        cell: (token) => (
          <Lines
            sub={<Mono>{token.prefix}</Mono>}
            phone={{
              under: [
                people.named(token.created_by_email),
                abilitiesLine(token),
              ],
            }}
          >
            {token.name}
          </Lines>
        ),
        sort: (a, b) => a.name.localeCompare(b.name),
      },
      {
        title: 'Acts as',
        grow: 2,
        cell: (token) => (
          <Lines sub={tokenRole(token)}>
            {people.named(token.created_by_email)}
          </Lines>
        ),
      },
      {
        title: 'Can do',
        grow: 3,
        cell: (token) => (
          <Lines sub={asksLine(token)}>{abilitiesLine(token)}</Lines>
        ),
      },
      {
        title: 'Apps',
        cell: (token) => {
          const reach = () => tokenReach(token, everyApp())
          return <Lines sub={reach().names}>{reach().line}</Lines>
        },
      },
      {
        title: 'Last used',
        cell: (token) =>
          token.last_used_at ? <When at={token.last_used_at} /> : 'Never',
        sort: (a, b) => (a.last_used_at ?? 0) - (b.last_used_at ?? 0),
      },
      {
        title: 'Status',
        keep: true,
        cell: (token) => {
          const life = () =>
            works(token) ? tokenLife(token, nowSeconds()) : undefined
          return (
            <Lines sub={life() && `${life()?.left} left`}>
              <Badge
                is={token.is_revoked ? 'bad' : life()?.soon ? 'need' : 'none'}
                text={tokenWord(token)}
              />
            </Lines>
          )
        },
      },
    ]

  return (
    <Page
      title="API tokens"
      action={{ verb: 'Create token', icon: 'plus', onAct: open }}
    >
      <Show when={made()}>
        {(token) => (
          <Section
            title="Copy it now"
            action={{ verb: 'Done', onAct: () => setMade(undefined) }}
          >
            <Row state="need" title={token().name}>
              <Copy value={token().value} label="Token" />
            </Row>
          </Section>
        )}
      </Show>
      <Show
        when={tokens().length > 0}
        fallback={<Empty title="No tokens yet" />}
      >
        <Table
          label="API tokens"
          columns={columns}
          items={tokens()}
          id={(token) => token.id}
          called={(token) => token.name}
          menu={(token) =>
            works(token)
              ? [{ title: 'Revoke', onAct: () => void revoke(token) }]
              : []
          }
          find={{
            label: 'Search API tokens',
            text: (token) =>
              `${token.name} ${people.named(token.created_by_email)}`,
          }}
          total={listed.data?.total}
        />
      </Show>
      <Sheet
        open={sheet.isOpen()}
        title="Create token"
        verb="Create"
        pending={actions.create.isPending}
        error={sheet.error(actions.create, 'Could not create the token')}
        onClose={sheet.close}
        onDone={() => void create()}
      >
        <Field
          kind="text"
          label="Name"
          value={edit()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Show when={services().length > 0}>
          <Field
            kind="select"
            label="Acts as"
            value={edit()?.actsAs ?? ''}
            options={[
              { id: '', title: 'Me' },
              ...services().map((user) => ({
                id: user.id,
                title: userName(user),
              })),
            ]}
            onChange={(actsAs) => {
              const account = services().find((user) => user.id === actsAs)
              const allowed = tokenRoles(own(), account?.role)
              const kept = allowed.find((role) => role.id === edit()?.role)
              sheet.patch({ actsAs, role: (kept ?? allowed[0]).id })
            }}
          />
        </Show>
        <Field
          kind="select"
          label="Role"
          value={edit()?.role ?? 'developer'}
          options={roles()}
          onChange={(next) => {
            const role = roles().find((each) => each.id === next)
            if (role) sheet.patch({ role: role.id })
          }}
        />
        <Field
          kind="select"
          label="Expires"
          value={edit()?.expiry ?? '90'}
          options={EXPIRIES}
          onChange={sheet.field('expiry')}
        />
        <Field
          kind="checks"
          label="Can"
          value={edit()?.abilities ?? []}
          options={ABILITIES}
          onChange={sheet.field('abilities')}
        />
        <Show when={asking().length > 0}>
          <Field
            kind="checks"
            label="Asks first"
            value={edit()?.asks ?? []}
            options={asking()}
            onChange={sheet.field('asks')}
          />
        </Show>
        <Show when={everyApp().length > 1}>
          <Field
            kind="checks"
            label="Only these apps"
            value={edit()?.apps ?? []}
            options={everyApp().map((app) => ({
              id: app.id,
              title: app.name,
              app: true,
            }))}
            onChange={sheet.field('apps')}
          />
        </Show>
      </Sheet>
    </Page>
  )
}
