// The accounts Oore signs in to the stores with: Google service accounts and
// App Store keys, of the organization or of one app.
import { createMemo, For, Show } from 'solid-js'
import { useCredentialActions, type Known } from '../data/credential-actions'
import {
  accountLine,
  isAccount,
  ownFirst,
  scopeOf,
  type SecretScope,
} from '../data/credentials'
import {
  editKey,
  freeSecret,
  keyError,
  newKey,
  STORES,
  type KeyEdit,
} from '../data/store-keys'
import { Empty, Field, Menu, Row, Section, Sheet, useOverlays } from '../kit'
import { AccountFields, WhoField } from './account-fields'
import { useCredentialRemoval } from './credential-removal'
import { Unread } from './empty-states'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'
import { sharedRow } from './shared-badge'

export function Accounts(props: {
  /** The app a new one is for, or the organization. */
  scope: SecretScope
  known: Known
}) {
  const overlays = useOverlays()
  const actions = useCredentialActions()
  const inApp = () => props.scope !== 'instance'
  const remove = useCredentialRemoval(props.known, inApp)
  const accounts = createMemo(() =>
    ownFirst(props.known.all().filter(isAccount)),
  )
  const sheet = useSheetDraft<KeyEdit>(actions.save)
  const edit = sheet.draft
  const apple = () => edit()?.store !== 'google_play'
  const replaced = () => accounts().find((each) => each.id === edit()?.id)
  useAskedToAdd(() => sheet.open(newKey('app_store')), 'key')

  const sheetTitle = () => {
    if (!edit()?.id) return 'Add store account'
    return apple() ? 'Edit key' : `Replace ${edit()?.name}`
  }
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
    const old = replaced()
    const added = now.who === 'everyone' ? 'instance' : props.scope
    await sheet.submit(
      () =>
        actions.save.mutate({ edit: now, scope: old ? scopeOf(old) : added }),
      () => overlays.notify(`${now.name.trim()} saved`),
    )
  }

  return (
    <Section
      title="Store accounts"
      action={{
        verb: 'Add account',
        icon: 'plus',
        onAct: () => sheet.open(newKey('app_store')),
      }}
    >
      <Show when={props.known.came() && accounts().length === 0}>
        <Empty title="No store accounts yet" />
      </Show>
      <Show when={props.known.askAgain()}>
        {(again) => <Unread title="Accounts did not load" onRetry={again()} />}
      </Show>
      <For each={accounts()} keyed={(account) => account.id}>
        {(account) => {
          const shared = () => sharedRow(account(), inApp())
          return (
            <Row
              title={account().name}
              meta={accountLine(account(), inApp())}
              badge={shared()?.badge}
              href={shared()?.href}
              at={account().updated_at}
            >
              <Show when={!shared()}>
                <Menu
                  label={`${account().name} actions`}
                  items={[
                    {
                      title: 'Replace',
                      onAct: () => sheet.open(editKey(account())),
                    },
                    { title: 'Delete', onAct: () => void remove(account()) },
                  ]}
                />
              </Show>
            </Row>
          )
        }}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title={sheetTitle()}
        verb="Save"
        pending={actions.save.isPending}
        error={sheet.error(actions.save, 'Could not save the account')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Show when={!edit()?.id}>
          <Field
            kind="select"
            label="Store"
            value={edit()?.store ?? 'app_store'}
            options={STORES}
            onChange={pickStore}
          />
        </Show>
        <Show when={apple() || !edit()?.id}>
          <Field
            kind={apple() ? 'text' : 'code'}
            label="Name"
            value={edit()?.name ?? ''}
            error={sheet.wrong('name')}
            onChange={sheet.field('name')}
          />
        </Show>
        <AccountFields
          apple={apple()}
          typed={edit()}
          wrong={sheet.wrong}
          onType={sheet.patch}
        />
        <Show when={inApp() && !edit()?.id}>
          <WhoField value={edit()?.who} onChange={sheet.field('who')} />
        </Show>
      </Sheet>
    </Section>
  )
}
