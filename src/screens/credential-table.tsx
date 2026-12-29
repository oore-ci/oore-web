// Every stored key of one kind in one table: the ones all apps share, and the
// ones an app keeps for itself.
import type { Credential } from '@oore/client/models'
import { createMemo, createSignal, Show, type Component } from 'solid-js'
import type { Known } from '../data/credential-actions'
import {
  availableTo,
  called,
  isAccount,
  isLeftBehind,
  isSecret,
  isShared,
  KINDS,
  kindName,
  usersOf,
} from '../data/credentials'
import { links } from '../data/links'
import { expiryBand } from '../data/signing-expiry'
import { dateName, nowSeconds } from '../data/time'
import {
  Bad,
  Covers,
  Empty,
  Lines,
  Mono,
  Page,
  Table,
  Views,
  When,
  type Act,
  type Column,
  type MenuItem,
} from '../kit'
import { CredentialSheet } from './credential-sheet'
import { mayChange, useCredentialTools } from './credential-tools'
import { Unread } from './empty-states'
import { useTabParam } from './screen-helpers'

const SCOPES = ['all', 'shared', 'apps'] as const
const SCOPE_CHOICES = [
  { id: 'all', title: 'All' },
  { id: 'shared', title: 'Shared' },
  { id: 'apps', title: 'App-specific' },
]

const COLUMNS: [Column<Credential>, ...Array<Column<Credential>>] = [
  {
    title: 'Name',
    grow: 2,
    cut: true,
    cell: (key) => (
      <Lines phone={{ under: [kindName(key)] }}>
        {isSecret(key) ? <Mono>{key.name}</Mono> : called(key)}
      </Lines>
    ),
    sort: (a, b) => called(a).localeCompare(called(b)),
  },
  {
    title: 'Type',
    cell: kindName,
    sort: (a, b) => kindName(a).localeCompare(kindName(b)),
  },
  {
    title: 'Available to',
    grow: 1.4,
    keep: true,
    cut: true,
    cell: availableTo,
    sort: (a, b) => availableTo(a).localeCompare(availableTo(b)),
  },
  {
    title: 'Used by',
    spare: true,
    cell: (key) => (
      <Show when={usersOf(key).length > 0} fallback="–">
        <Covers apps={usersOf(key)} />
      </Show>
    ),
    sort: (a, b) => usersOf(b).length - usersOf(a).length,
  },
  {
    title: 'Expires',
    has: (key) => Boolean(key.expires_at),
    cell: (key) => (
      <Show when={key.expires_at} fallback="–">
        {(at) => (
          <Show when={expiryBand(at(), nowSeconds())} fallback={dateName(at())}>
            <Bad>{dateName(at())}</Bad>
          </Show>
        )}
      </Show>
    ),
    sort: (a, b) =>
      (a.expires_at ?? Infinity) - (b.expires_at ?? Infinity) || 0,
  },
  {
    title: 'Updated',
    cell: (key) => <When at={key.updated_at} />,
    sort: (a, b) => b.updated_at - a.updated_at,
  },
]

export function CredentialTable(props: {
  title: string
  /** What the search box says while it is empty. */
  find: string
  nothing: string
  known: Known
  /** Which of the stored keys the page is about. */
  of: (key: Credential) => boolean
  action: Act
  /** Where a new one is typed. */
  Adding: Component
}) {
  const tools = useCredentialTools(props.known)
  const [scope, setScope] = useTabParam(SCOPES, 'all')
  const [edited, setEdited] = createSignal<Credential>()
  const [editing, setEditing] = createSignal(false)
  const keys = createMemo(() =>
    props.known
      .all()
      .filter(props.of)
      .toSorted((a, b) => Number(isShared(b)) - Number(isShared(a))),
  )
  /** Nothing to choose between where every key is of one sort. */
  const mixed = () =>
    keys().some(isShared) && !keys().every((key) => isShared(key))
  const shown = createMemo(() =>
    !mixed() || scope() === 'all'
      ? keys()
      : keys().filter((key) => isShared(key) === (scope() === 'shared')),
  )
  const menu = (key: Credential): Array<MenuItem> =>
    mayChange(key)
      ? [
          ...(isLeftBehind(key)
            ? []
            : [
                {
                  title: 'Edit',
                  onAct: () => {
                    setEdited(() => key)
                    setEditing(true)
                  },
                },
              ]),
          { title: 'Delete', onAct: () => void tools.destroy(key) },
        ]
      : []
  return (
    <Page title={props.title} action={props.action}>
      <Show when={props.known.askAgain()}>
        {(again) => (
          <Unread title={`${props.title} did not load`} onRetry={again()} />
        )}
      </Show>
      <Show
        when={keys().length > 0}
        fallback={
          <Show when={props.known.came()}>
            <Empty title={props.nothing} />
          </Show>
        }
      >
        <Table
          label={props.title}
          columns={COLUMNS}
          items={shown()}
          id={(key) => key.id}
          called={called}
          href={(key) =>
            links.credential(
              key.id,
              key.project_id ?? undefined,
              isAccount(key),
            )
          }
          menu={menu}
          find={{
            label: props.find,
            text: (key) =>
              [
                key.name,
                key.detail,
                KINDS[key.kind],
                kindName(key),
                availableTo(key),
                ...usersOf(key).map((app) => app.name),
              ].join(' '),
          }}
          tools={
            <Show when={mixed()}>
              <Views
                label="Available to"
                value={scope()}
                onChange={setScope}
                options={SCOPE_CHOICES}
              />
            </Show>
          }
        />
      </Show>
      <Show when={edited()}>
        {(key) => (
          <CredentialSheet
            open={editing()}
            credential={key()}
            onClose={() => setEditing(false)}
          />
        )}
      </Show>
      <props.Adding />
    </Page>
  )
}
