// The accounts Oore signs in to the stores with, Google service accounts and
// App Store keys, of the organization or of one app, and adding one.
import { createMemo, For, Show } from 'solid-js'
import { useCredentialActions, type Known } from '../data/credential-actions'
import {
  EVERYONE,
  isAccount,
  isShared,
  ownFirst,
  type SecretScope,
} from '../data/credentials'
import {
  freeSecret,
  keyError,
  newKey,
  STORES,
  type KeyEdit,
} from '../data/store-keys'
import { Empty, Field, Section, Sheet, useOverlays } from '../kit'
import { AccountFields, WhoField } from './account-fields'
import { CredentialRow } from './credential-row'
import { Unread } from './empty-states'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'

export function Accounts(props: {
  /** The app a new one is for, or nothing on the organization's page. */
  projectId?: string
  known: Known
}) {
  const overlays = useOverlays()
  const { save: adding } = useCredentialActions()
  const accounts = createMemo(() =>
    ownFirst(props.known.all()).filter(
      (each) =>
        isAccount(each) && (props.projectId !== undefined || isShared(each)),
    ),
  )
  const sheet = useSheetDraft<KeyEdit>(adding)
  const edit = sheet.draft
  const apple = () => edit()?.store !== 'google_play'
  const open = () => sheet.open(newKey('app_store'))
  useAskedToAdd(open, 'key')

  const pickStore = (store: string) =>
    sheet.patch({
      store,
      files: [],
      name: store === 'google_play' ? freeSecret(props.known.all()) : '',
    })
  const save = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(keyError(now, now.files.length))) return
    const { projectId } = props
    const scope: SecretScope =
      projectId === undefined || now.who === EVERYONE
        ? 'instance'
        : { projectId }
    await sheet.submit(
      () => adding.mutate({ edit: now, scope }),
      () => overlays.notify(`${now.name.trim()} saved`),
    )
  }

  return (
    <Section
      title="Store accounts"
      action={{ verb: 'Add', says: 'Add account', icon: 'plus', onAct: open }}
    >
      <Show when={props.known.came() && accounts().length === 0}>
        <Empty title="No store accounts yet" />
      </Show>
      <Show when={props.known.askAgain()}>
        {(again) => <Unread title="Accounts did not load" onRetry={again()} />}
      </Show>
      <For each={accounts()} keyed={(account) => account.id}>
        {(account) => (
          <CredentialRow
            credential={account()}
            known={props.known}
            projectId={props.projectId}
          />
        )}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title="Add store account"
        verb="Save"
        pending={adding.isPending}
        error={sheet.error(adding, 'Could not save the account')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="select"
          label="Store"
          value={edit()?.store ?? 'app_store'}
          options={STORES}
          onChange={pickStore}
        />
        <Field
          kind={apple() ? 'text' : 'code'}
          label="Name"
          value={edit()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <AccountFields
          apple={apple()}
          typed={edit()}
          wrong={sheet.wrong}
          onType={sheet.patch}
        />
        <Show when={props.projectId !== undefined}>
          <WhoField value={edit()?.who} onChange={sheet.field('who')} />
        </Show>
      </Sheet>
    </Section>
  )
}
