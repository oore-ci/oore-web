// The stores an app publishes to: one row each, with how its last check went.
import type {
  Project,
  UpdateProjectAppStoreConnectionRequest,
  UpdateProjectGooglePlayConnectionRequest,
} from '@oore/client/models'
import { getProjectStoresOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { Show } from 'solid-js'
import { answer } from '../data/answer'
import type { useAppActions } from '../data/app-actions'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  useCredentialActions,
  useCredentials,
} from '../data/credential-actions'
import { appleChoices, googleChoices, likely, NEW } from '../data/credentials'
import { freeSecret, keyError, type KeyEdit } from '../data/store-keys'
import { joinMeta } from '../data/words'
import {
  Bad,
  Button,
  Field,
  Menu,
  Row,
  Section,
  Sheet,
  useOverlays,
  type MenuItem,
} from '../kit'
import { AccountFields, WhoField } from './account-fields'
import { useActionRunner, useSheetDraft } from './screen-helpers'

type Actions = ReturnType<typeof useAppActions>
type Store = 'appStore' | 'play'

const STORES = { appStore: 'App Store', play: 'Google Play' }

interface StoreEdit {
  store: Store
  /** The key or the account, `NEW`, or '' until someone picks another. */
  picked: string
  appId: string
  /** What is typed for a new one. */
  who: string
  keyId: string
  issuerId: string
  files: Array<File>
}

/** What a store connection is saved as, and what the store is asked with. */
type Saved =
  | UpdateProjectAppStoreConnectionRequest
  | UpdateProjectGooglePlayConnectionRequest

/** How the last check of a store connection went, as a row draws it. */
function checked(last: { ok: boolean; message: string } | null | undefined) {
  if (!last) return { state: undefined, wrong: undefined }
  return last.ok
    ? { state: 'ok' as const, wrong: undefined }
    : { state: 'bad' as const, wrong: last.message }
}

function StoreRow(props: {
  title: string
  check: { ok: boolean; message: string } | null | undefined
  connected: boolean
  details: string
  actions: Array<MenuItem>
  onConnect: () => void
}) {
  const last = () => checked(props.check)
  return (
    <Row
      state={last().state}
      title={props.title}
      meta={
        <Show when={last().wrong} fallback={props.details}>
          {(wrong) => <Bad>{wrong()}</Bad>}
        </Show>
      }
    >
      <Show
        when={props.connected}
        fallback={<Button onClick={() => props.onConnect()}>Connect</Button>}
      >
        <Menu label={`${props.title} actions`} items={props.actions} />
      </Show>
    </Row>
  )
}

export function Stores(props: { project: Project; actions: Actions }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const path = () => ({ project_id: props.project.id })
  const asked = useQuery(() =>
    optional(getProjectStoresOptions({ client: client(), path: path() })),
  )
  const known = useCredentials(() => props.project.id)
  const accounts = useCredentialActions()
  const appStore = () => answer(asked)?.app_store ?? undefined
  const play = () => answer(asked)?.google_play ?? undefined
  /** An account that was deleted says so before what Google last said. */
  const playCheck = () => {
    const now = play()
    return now && !now.service_account_secret_present
      ? { ok: false, message: `${now.service_account_secret} was deleted` }
      : now?.last_check
  }
  const storeSheet = useSheetDraft<StoreEdit>(
    props.actions.setAppStore,
    props.actions.setPlay,
    accounts.save,
  )
  const storeDraft = storeSheet.draft
  const apple = () => storeDraft()?.store !== 'play'
  /** The account in use, unless it was deleted: then another is wanted. */
  const account = () =>
    play()?.service_account_secret_present
      ? play()?.service_account_secret
      : undefined
  const choices = () =>
    apple() ? appleChoices(known.all()) : googleChoices(known.all(), account())
  /** What is connected, else the first that fits, else a new one. */
  const picked = () =>
    storeDraft()?.picked ||
    (apple() ? appStore()?.key.id : account()) ||
    likely(choices())

  const open = (store: Store) =>
    storeSheet.open({
      store,
      picked: '',
      appId:
        (store === 'appStore' ? appStore()?.bundle_id : play()?.package_name) ??
        '',
      who: 'app',
      keyId: '',
      issuerId: '',
      files: [],
    })
  /** The store is asked at once; what it says shows on the app's row. */
  const ask = async (saved: Saved) => {
    const result =
      'app_store_connect_key_id' in saved
        ? await props.actions.checkAppStore.mutate(saved)
        : await props.actions.checkPlay.mutate(saved)
    return result?.ok ?? false
  }
  /** A new key or account, as the organization's page would add it. */
  const typed = (draft: StoreEdit): KeyEdit => ({
    ...draft,
    store: draft.store === 'play' ? 'google_play' : 'app_store',
    name:
      draft.store === 'play'
        ? freeSecret(known.all())
        : `${props.project.name} ${draft.keyId.trim()}`,
  })
  /** What stands in the way of saving, said at its own field. */
  const wrong = (draft: StoreEdit) => {
    if (picked() !== NEW) return undefined
    const found = keyError(typed(draft), draft.files.length)
    // It is named here, so the name is never what is wrong.
    return found && found[0] !== 'name' && found[0] !== 'id'
      ? ([found[0], found[1]] as const)
      : undefined
  }
  const connection = (draft: StoreEdit, id: string): Saved => {
    const appId = draft.appId.trim() || null
    return draft.store === 'play'
      ? { service_account_secret: id, package_name: appId }
      : { app_store_connect_key_id: id, bundle_id: appId }
  }
  const save = async () => {
    const draft = storeDraft()
    if (!draft) return
    if (storeSheet.stopped(wrong(draft))) return
    await storeSheet.submit(
      async () => {
        let id = picked()
        if (id === NEW) {
          id = await accounts.save.mutate({
            edit: typed(draft),
            scope:
              draft.who === 'everyone'
                ? 'instance'
                : { projectId: props.project.id },
          })
        }
        // A second try starts from what the first one stored.
        storeSheet.patch({ picked: id })
        const sent = connection(draft, id)
        if ('app_store_connect_key_id' in sent) {
          await props.actions.setAppStore.mutate(sent)
        } else {
          await props.actions.setPlay.mutate(sent)
        }
        return ask(sent).catch(() => undefined)
      },
      (took) =>
        overlays.notify(
          took
            ? `${STORES[draft.store]} connected`
            : `${STORES[draft.store]} saved. Its check failed`,
        ),
    )
  }
  const again = (store: Store) => {
    const now = store === 'appStore' ? appStore() : play()
    if (!now) return
    const saved: Saved =
      'key' in now
        ? {
            app_store_connect_key_id: now.key.id,
            bundle_id: now.bundle_id ?? null,
          }
        : {
            service_account_secret: now.service_account_secret,
            package_name: now.package_name ?? null,
          }
    return runner.run(() => ask(saved), {
      describe: (took) =>
        took
          ? `${STORES[store]} accepts the key`
          : `The ${STORES[store]} check failed`,
      failed: `Could not check ${STORES[store]}`,
    })
  }
  const disconnect = (store: Store) => {
    const name = STORES[store]
    return runner.confirmAndRun(
      {
        title: `Disconnect ${name}?`,
        consequence: `Pipelines that publish to ${name} with it stop publishing.`,
        verb: 'Disconnect',
      },
      () =>
        store === 'appStore'
          ? props.actions.clearAppStore.mutate()
          : props.actions.clearPlay.mutate(),
      { done: `${name} disconnected`, failed: `Could not disconnect ${name}` },
    )
  }
  const saving = () =>
    accounts.save.isPending ||
    props.actions.setAppStore.isPending ||
    props.actions.setPlay.isPending ||
    (storeSheet.isOpen() &&
      (props.actions.checkAppStore.isPending ||
        props.actions.checkPlay.isPending))
  const menu = (store: Store) => [
    { title: 'Check now', onAct: () => void again(store) },
    { title: 'Change', onAct: () => open(store) },
    { title: 'Disconnect', onAct: () => void disconnect(store) },
  ]

  return (
    <Section title="Stores">
      <StoreRow
        title="App Store"
        check={appStore()?.last_check}
        connected={Boolean(appStore())}
        details={joinMeta(appStore()?.key.name, appStore()?.bundle_id)}
        actions={menu('appStore')}
        onConnect={() => open('appStore')}
      />
      <StoreRow
        title="Google Play"
        check={playCheck()}
        connected={Boolean(play())}
        details={joinMeta(play()?.package_name, play()?.service_account_secret)}
        actions={menu('play')}
        onConnect={() => open('play')}
      />
      <Sheet
        open={storeSheet.isOpen()}
        title={STORES[storeDraft()?.store ?? 'appStore']}
        verb="Save"
        pending={saving()}
        error={storeSheet.error(
          [
            accounts.save,
            props.actions.setAppStore,
            props.actions.setPlay,
          ].find((sent) => sent.isError),
          'Could not save the connection',
        )}
        onClose={storeSheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="select"
          label={apple() ? 'Key' : 'Service account'}
          value={picked()}
          options={choices()}
          onChange={storeSheet.field('picked')}
        />
        <Show when={picked() === NEW}>
          <AccountFields
            apple={apple()}
            typed={storeDraft()}
            wrong={storeSheet.wrong}
            onType={storeSheet.patch}
          />
          <WhoField
            value={storeDraft()?.who}
            onChange={storeSheet.field('who')}
          />
        </Show>
        <Field
          kind="code"
          label={apple() ? 'Bundle ID' : 'Package'}
          value={storeDraft()?.appId ?? ''}
          placeholder="com.example.app"
          onChange={storeSheet.field('appId')}
        />
      </Sheet>
    </Section>
  )
}
