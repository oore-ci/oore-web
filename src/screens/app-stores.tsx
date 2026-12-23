// What an app signs with and the stores it publishes to: the identities in
// its library, and one row a store with how its last check went.
import type {
  Project,
  SigningIdentity,
  UpdateProjectAppStoreConnectionRequest,
  UpdateProjectGooglePlayConnectionRequest,
} from '@oore/client/models'
import {
  getProjectStoresOptions,
  listAppStoreConnectKeysOptions,
  listProjectSecretsOptions,
  listSigningIdentitiesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import type { useAppActions } from '../data/app-actions'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { seesEveryApp } from '../data/permissions'
import { useSecrets } from '../data/secret-actions'
import { session } from '../data/session'
import { identityLine, usedBy } from '../data/signing'
import { useSigningActions } from '../data/signing-actions'
import { useStoreKeyActions } from '../data/store-key-actions'
import { freeSecret, PLAY_SECRET } from '../data/store-keys'
import { nowSeconds } from '../data/time'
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
import { useActionRunner, useSheetDraft } from './screen-helpers'
import { SigningSheet } from './signing-sheet'

type Actions = ReturnType<typeof useAppActions>

const STORES = { appStore: 'App Store', play: 'Google Play' }

/** The choice that adds a key or an account instead of taking one. */
const NEW = 'new'

interface StoreEdit {
  store: 'appStore' | 'play'
  keyId: string
  secret: string
  appId: string
  newKeyId: string
  issuerId: string
  files: Array<File>
}

const EMPTY: Omit<StoreEdit, 'store'> = {
  keyId: '',
  secret: '',
  appId: '',
  newKeyId: '',
  issuerId: '',
  files: [],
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
  /** Why it cannot be connected from here, when it cannot. */
  blocked?: string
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
        <Show when={last().wrong} fallback={props.details || props.blocked}>
          {(wrong) => <Bad>{wrong()}</Bad>}
        </Show>
      }
    >
      <Show
        when={props.connected}
        fallback={
          <Show when={!props.blocked}>
            <Button onClick={() => props.onConnect()}>Connect</Button>
          </Show>
        }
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
  // App Store keys belong to the instance; only its admins can list them.
  const keys = useQuery(() =>
    when(
      optional(listAppStoreConnectKeysOptions({ client: client() })),
      seesEveryApp(session().role),
    ),
  )
  const secrets = useQuery(() =>
    optional(listProjectSecretsOptions({ client: client(), path: path() })),
  )
  const library = useQuery(() =>
    optional(listSigningIdentitiesOptions({ client: client(), path: path() })),
  )
  const added = useSecrets(() => ({ projectId: props.project.id }))
  const keyActions = useStoreKeyActions()
  const identities = () => answer(library)?.identities ?? []
  const signing = useSigningActions(() => props.project.id)
  /** The sheet is open: adding ('new') or replacing one identity's files. */
  const [signingSheet, setSigningSheet] = createSignal<
    SigningIdentity | 'new'
  >()
  const replaced = () => {
    const target = signingSheet()
    return target === 'new' ? undefined : target
  }
  const removeIdentity = async (identity: SigningIdentity) => {
    const users = usedBy(identity)
    if (users.length > 0) {
      overlays.notify(`${users.join(', ')} still signs with ${identity.name}`)
      return
    }
    await runner.confirmAndRun(
      {
        title: `Delete ${identity.name}?`,
        consequence: 'Its certificate or keystore is removed from Oore.',
        verb: 'Delete',
        danger: true,
      },
      () => signing.remove.mutate(identity.id),
      { failed: `Could not delete ${identity.name}` },
    )
  }
  const appStore = () => answer(asked)?.app_store ?? undefined
  const play = () => answer(asked)?.google_play ?? undefined
  const keyChoices = () => [
    ...(answer(keys, seesEveryApp(session().role))?.keys ?? []).map((key) => ({
      id: key.id,
      title: `${key.name} · ${key.key_id}`,
    })),
    { id: NEW, title: 'A new key' },
  ]
  const secretNames = () =>
    (answer(secrets)?.secrets ?? []).map((secret) => secret.name)
  const secretChoices = () => {
    const names = secretNames()
    const now = play()?.service_account_secret
    if (now && !names.includes(now)) names.unshift(now)
    return [
      ...names.map((name) => ({ id: name, title: name })),
      { id: NEW, title: 'A new .json file' },
    ]
  }
  /** The secret that most likely holds the account, else a new file. */
  const likely = () =>
    play()?.service_account_secret ??
    secretNames().find((name) => name.startsWith(PLAY_SECRET)) ??
    NEW

  const storeSheet = useSheetDraft<StoreEdit>(
    props.actions.setAppStore,
    props.actions.setPlay,
    keyActions.add,
    added.add,
  )
  const storeDraft = storeSheet.draft

  const open = (store: 'appStore' | 'play') => {
    if (store === 'appStore') {
      storeSheet.open({
        ...EMPTY,
        store,
        keyId: appStore()?.key.id ?? keyChoices()[0].id,
        appId: appStore()?.bundle_id ?? '',
      })
      return
    }
    storeSheet.open({
      ...EMPTY,
      store,
      secret: likely(),
      appId: play()?.package_name ?? '',
    })
  }
  /** The store is asked at once; what it says shows on the app's row. */
  const ask = async (saved: Saved) => {
    const result =
      'app_store_connect_key_id' in saved
        ? await props.actions.checkAppStore.mutate(saved)
        : await props.actions.checkPlay.mutate(saved)
    return result?.ok ?? false
  }
  /** What stands in the way of saving, said at its own field. */
  const wrong = (draft: StoreEdit): [keyof StoreEdit, string] | undefined => {
    const file = draft.files.length
    if (draft.store === 'play') {
      return draft.secret === NEW && file === 0
        ? ['files', 'Pick the service account .json']
        : undefined
    }
    if (draft.keyId !== NEW) return undefined
    if (draft.newKeyId.trim() === '') return ['newKeyId', 'Add the key ID']
    if (draft.issuerId.trim() === '') return ['issuerId', 'Add the issuer ID']
    return file === 0 ? ['files', 'Pick the .p8 file'] : undefined
  }
  /** Stores what is new first: a key or an account that is not here yet. */
  const settle = async (draft: StoreEdit): Promise<Saved> => {
    const appId = draft.appId.trim() || null
    const [file] = draft.files
    if (draft.store === 'appStore') {
      const id =
        draft.keyId === NEW
          ? await keyActions.add.mutate({
              name: `${props.project.name} ${draft.newKeyId.trim()}`,
              keyId: draft.newKeyId.trim(),
              issuerId: draft.issuerId.trim(),
              file,
            })
          : draft.keyId
      return { app_store_connect_key_id: id, bundle_id: appId }
    }
    if (draft.secret !== NEW) {
      return { service_account_secret: draft.secret, package_name: appId }
    }
    const name = freeSecret(secretNames())
    await added.add.mutate({ name, value: await file.text() })
    return { service_account_secret: name, package_name: appId }
  }
  const save = async () => {
    const draft = storeDraft()
    if (!draft) return
    const stops = wrong(draft)
    if (stops) {
      storeSheet.refuse(...stops)
      return
    }
    await storeSheet.submit(
      async () => {
        const sent = await settle(draft)
        // A second try starts from what the first one stored.
        storeSheet.patch(
          'app_store_connect_key_id' in sent
            ? { keyId: sent.app_store_connect_key_id }
            : { secret: sent.service_account_secret },
        )
        if ('app_store_connect_key_id' in sent) {
          await props.actions.setAppStore.mutate(sent)
        } else {
          await props.actions.setPlay.mutate(sent)
        }
        return ask(sent).catch(() => undefined)
      },
      (took) =>
        overlays.notify(
          took === false
            ? `${STORES[draft.store]} saved. Its check failed`
            : `${STORES[draft.store]} connected`,
        ),
    )
  }
  const again = (store: 'appStore' | 'play') => {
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
  const disconnect = (store: 'appStore' | 'play') => {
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
    keyActions.add.isPending ||
    added.add.isPending ||
    props.actions.setAppStore.isPending ||
    props.actions.setPlay.isPending ||
    (storeSheet.isOpen() &&
      (props.actions.checkAppStore.isPending ||
        props.actions.checkPlay.isPending))
  const menu = (store: 'appStore' | 'play') => [
    { title: 'Check again', onAct: () => void again(store) },
    { title: 'Change', onAct: () => open(store) },
    { title: 'Disconnect', onAct: () => void disconnect(store) },
  ]

  return (
    <Section
      title="Signing and stores"
      action={{ verb: 'Add signing', onAct: () => setSigningSheet('new') }}
    >
      <For each={identities()} keyed={(identity) => identity.id}>
        {(identity) => {
          const line = createMemo(() => identityLine(identity(), nowSeconds()))
          return (
            <Row
              state={line().bad ? 'bad' : undefined}
              title={identity().name}
              meta={line().text}
            >
              <Menu
                label={`${identity().name} actions`}
                items={[
                  {
                    title: 'Replace files',
                    onAct: () => {
                      setSigningSheet(identity())
                    },
                  },
                  {
                    title: 'Delete',
                    onAct: () => void removeIdentity(identity()),
                  },
                ]}
              />
            </Row>
          )
        }}
      </For>
      <SigningSheet
        open={signingSheet() !== undefined}
        project={props.project}
        replaces={replaced()}
        onClose={() => setSigningSheet(undefined)}
      />
      <StoreRow
        title="App Store"
        check={appStore()?.last_check}
        connected={Boolean(appStore())}
        blocked={
          seesEveryApp(session().role) ? undefined : 'An admin connects it'
        }
        details={[appStore()?.key.name, appStore()?.bundle_id]
          .filter(Boolean)
          .join(' · ')}
        actions={menu('appStore')}
        onConnect={() => open('appStore')}
      />
      <StoreRow
        title="Google Play"
        check={play()?.last_check}
        connected={Boolean(play())}
        details={[play()?.package_name, play()?.service_account_secret]
          .filter(Boolean)
          .join(' · ')}
        actions={menu('play')}
        onConnect={() => open('play')}
      />
      <Sheet
        open={storeSheet.isOpen()}
        title={storeDraft()?.store === 'appStore' ? 'App Store' : 'Google Play'}
        verb="Save"
        pending={saving()}
        error={storeSheet.error(
          [
            keyActions.add,
            added.add,
            props.actions.setAppStore,
            props.actions.setPlay,
          ].find((sent) => sent.isError),
          'Could not save the connection',
        )}
        onClose={storeSheet.close}
        onDone={() => void save()}
      >
        <Show
          when={storeDraft()?.store === 'appStore'}
          fallback={
            <>
              <Field
                kind="select"
                label="Service account"
                value={storeDraft()?.secret ?? ''}
                options={secretChoices()}
                onChange={storeSheet.field('secret')}
              />
              <Show when={storeDraft()?.secret === NEW}>
                <Field
                  kind="file"
                  label="Service account .json"
                  accept=".json"
                  value={storeDraft()?.files ?? []}
                  error={storeSheet.wrong('files')}
                  onChange={storeSheet.field('files')}
                />
              </Show>
              <Field
                kind="code"
                label="Package"
                value={storeDraft()?.appId ?? ''}
                placeholder="com.example.app"
                onChange={storeSheet.field('appId')}
              />
            </>
          }
        >
          <Field
            kind="select"
            label="Key"
            value={storeDraft()?.keyId ?? ''}
            options={keyChoices()}
            onChange={storeSheet.field('keyId')}
          />
          <Show when={storeDraft()?.keyId === NEW}>
            <Field
              kind="code"
              label="Key ID"
              value={storeDraft()?.newKeyId ?? ''}
              error={storeSheet.wrong('newKeyId')}
              onChange={storeSheet.field('newKeyId')}
            />
            <Field
              kind="code"
              label="Issuer ID"
              value={storeDraft()?.issuerId ?? ''}
              error={storeSheet.wrong('issuerId')}
              onChange={storeSheet.field('issuerId')}
            />
            <Field
              kind="file"
              label="Private key"
              accept=".p8"
              value={storeDraft()?.files ?? []}
              error={storeSheet.wrong('files')}
              onChange={storeSheet.field('files')}
            />
          </Show>
          <Field
            kind="code"
            label="Bundle ID"
            value={storeDraft()?.appId ?? ''}
            placeholder="com.example.app"
            onChange={storeSheet.field('appId')}
          />
        </Show>
      </Sheet>
    </Section>
  )
}
