// The stores an app publishes to: one row each, with how its last check went.
import type {
  Project,
  StoreReadStatus,
  UpdateProjectAppStoreConnectionRequest,
  UpdateProjectGooglePlayConnectionRequest,
} from '@oore/client/models'
import { getProjectStoresOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { answer, known as knownNow } from '../data/answer'
import type { useAppActions } from '../data/app-actions'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  useCredentialActions,
  useCredentials,
} from '../data/credential-actions'
import {
  accountName,
  appleChoices,
  disconnection,
  googleChoices,
  lastUse,
  likely,
  NEW,
  sharedInstead,
  uploadsOff,
} from '../data/credentials'
import { links } from '../data/links'
import { useFirebase } from '../data/use-firebase'
import { pollNow } from '../data/live'
import { isReading, readLine, rowState, statusOf } from '../data/store-status'
import { READING_MS } from '../data/use-vitals'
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
  type Act,
  type MenuItem,
} from '../kit'
import { Firebase } from './app-firebase'
import { useStoreCheck } from './app-health'
import { AccountFields, WhoField } from './account-fields'
import { useActionRunner, useSheetDraft } from './screen-helpers'
import { FixButton, useDetails } from './store-trouble'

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

/** A connected store: whose account, and how the last read went. */
function StoreRow(props: {
  title: string
  status: StoreReadStatus | undefined
  /** What it is connected with: "com.example.app", "PLAY", "Shared". */
  details: string
  actions: Array<MenuItem>
  /** Connects it, or opens what it is connected with to be changed. */
  onOpen: () => void
}) {
  const details = useDetails(() => props.title)
  const problem = () => props.status?.problem ?? undefined
  return (
    <Row
      state={props.status && rowState(props.status)}
      title={props.title}
      meta={
        <Show
          when={problem()}
          fallback={joinMeta(
            props.details,
            props.status && readLine(props.status),
          )}
        >
          {(wrong) => <Bad>{wrong().message}</Bad>}
        </Show>
      }
    >
      <Show
        when={props.status}
        fallback={<Button onClick={() => props.onOpen()}>Connect</Button>}
      >
        <FixButton problem={problem()} onChange={() => props.onOpen()} />
        <Menu
          label={`${props.title} actions`}
          items={[...details.item(problem()), ...props.actions]}
        />
        <details.Sheet />
      </Show>
    </Row>
  )
}

export function Stores(props: { project: Project; actions: Actions }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const path = () => ({ project_id: props.project.id })
  const asked = useQuery(() => ({
    ...optional(getProjectStoresOptions({ client: client(), path: path() })),
    refetchInterval: ({ state }) =>
      [state.data?.app_store, state.data?.google_play].some(
        (store) => store && isReading(store),
      )
        ? pollNow(READING_MS)
        : false,
  }))
  const firebase = useFirebase(() => props.project.id)
  const known = useCredentials(() => props.project.id)
  const accounts = useCredentialActions()
  const read = useStoreCheck(() => props.project.id)
  const appStore = () => answer(asked)?.app_store ?? undefined
  const play = () => answer(asked)?.google_play ?? undefined
  const appStoreStatus = () => {
    const now = appStore()
    return now && statusOf(now)
  }
  /** An account that was deleted says so before what Google last said. */
  const playStatus = (): StoreReadStatus | undefined => {
    const now = play()
    return now && !now.service_account_secret_present
      ? {
          reading: false,
          problem: {
            code: 'key_invalid',
            message: 'The Google account was deleted',
          },
        }
      : now && statusOf(now)
  }
  /** Pipelines that would publish to Google Play, but have it turned off. */
  const off = () =>
    play()
      ? (answer(asked)?.uploads ?? []).filter((upload) => !upload.enabled)
      : []
  const storeSheet = useSheetDraft<StoreEdit>(
    props.actions.setAppStore,
    props.actions.setPlay,
    accounts.save,
  )
  const storeDraft = storeSheet.draft
  const apple = () => storeDraft()?.store !== 'play'
  /** The account in use, unless it was deleted: then another is wanted. */
  const account = () =>
    play()?.service_account_secret_present ? play()?.credential_id : undefined
  const choices = () =>
    apple()
      ? appleChoices(known.all())
      : googleChoices(known.all(), {
          id: account() ?? undefined,
          name: play()?.service_account_secret ?? '',
        })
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
  /**
   * Asks whether the account may publish. The app's row says what comes back,
   * like for the read that goes on beside it.
   */
  const ask = (saved: Saved) =>
    ('app_store_connect_key_id' in saved
      ? props.actions.checkAppStore.mutate(saved)
      : props.actions.checkPlay.mutate(saved)
    ).catch(() => undefined)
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
    return found && found[0] !== 'name'
      ? ([found[0], found[1]] as const)
      : undefined
  }
  const connection = (
    packageName: string | null | undefined,
    id: string,
  ): UpdateProjectGooglePlayConnectionRequest => ({
    credential_id: id,
    package_name: packageName?.trim() || null,
  })
  const sentFor = (draft: StoreEdit, id: string): Saved =>
    draft.store === 'play'
      ? connection(draft.appId, id)
      : {
          app_store_connect_key_id: id,
          bundle_id: draft.appId.trim() || null,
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
        const sent = sentFor(draft, id)
        if ('app_store_connect_key_id' in sent) {
          await props.actions.setAppStore.mutate(sent)
        } else {
          await props.actions.setPlay.mutate(sent)
        }
        void ask(sent)
      },
      () => overlays.notify(`${STORES[draft.store]} connected`),
    )
  }
  /** Tries each account, then has every store read. */
  const check = (): Act => {
    const act = read()
    return {
      ...act,
      onAct: () => {
        const apple = appStore()
        const google = play()
        if (apple) {
          void ask({
            app_store_connect_key_id: apple.key.id,
            bundle_id: apple.bundle_id ?? null,
          })
        }
        if (google) void ask(connection(google.package_name, account() ?? ''))
        act.onAct?.()
      },
    }
  }
  const keyOf = (store: Store) => {
    const id = store === 'appStore' ? appStore()?.key.id : play()?.credential_id
    return known.all().find((each) => each.id === id)
  }
  const disconnect = (store: Store) => {
    const name = STORES[store]
    const purpose = store === 'appStore' ? 'app_store' : 'google_play'
    const key = keyOf(store)
    const publishing = (answer(asked)?.uploads ?? []).filter(
      (upload) => upload.enabled && upload.store === purpose,
    )
    const goes = key && lastUse(key, purpose) ? key.id : undefined
    return runner.confirmAndRun(
      disconnection(
        name,
        publishing.map((upload) => upload.pipeline_name),
        key,
        purpose,
      ),
      async () => {
        await (store === 'appStore'
          ? props.actions.clearAppStore.mutate()
          : props.actions.clearPlay.mutate())
        if (goes) await accounts.remove.mutate(goes)
      },
      { done: `${name} disconnected`, failed: `Could not disconnect ${name}` },
    )
  }
  const instead = () => sharedInstead(known.all(), account() ?? undefined)
  const useShared = (id: string) =>
    runner.run(
      () => props.actions.setPlay.mutate(connection(play()?.package_name, id)),
      {
        done: 'Google Play uses the shared account',
        failed: 'Could not change the account',
      },
    )
  const turnOn = () => {
    const id = account()
    if (!id) return
    void runner.run(
      () =>
        props.actions.setPlay.mutate({
          ...connection(play()?.package_name, id),
          turn_on_uploads: true,
        }),
      {
        done: 'Uploads are on',
        failed: 'Could not turn the uploads on',
      },
    )
  }
  const any = () =>
    Boolean(appStore() ?? play() ?? knownNow(firebase.asked)?.connection)
  const saving = () =>
    accounts.save.isPending ||
    props.actions.setAppStore.isPending ||
    props.actions.setPlay.isPending
  const menu = (store: Store): Array<MenuItem> => [
    { title: 'Change', onAct: () => open(store) },
    ...(store === 'play' && instead()
      ? [
          {
            title: 'Use the shared account',
            onAct: () => void useShared(instead()?.id ?? ''),
          },
        ]
      : []),
    { title: 'Disconnect', onAct: () => void disconnect(store) },
  ]

  return (
    <Section title="Stores" action={any() ? check() : undefined}>
      <StoreRow
        title="App Store"
        status={appStoreStatus()}
        details={joinMeta(
          appStore()?.bundle_id,
          appStore()?.key.name,
          appStore() && !appStore()?.key.project_id && 'Shared',
        )}
        actions={menu('appStore')}
        onOpen={() => open('appStore')}
      />
      <StoreRow
        title="Google Play"
        status={playStatus()}
        details={joinMeta(
          play()?.package_name,
          accountName(play()?.account) ?? play()?.service_account_secret,
          play()?.shared && 'Shared',
        )}
        actions={menu('play')}
        onOpen={() => open('play')}
      />
      <Show when={off().length > 0}>
        <Row
          state="need"
          title={uploadsOff(off().map((upload) => upload.pipeline_name))}
        >
          <Button onClick={turnOn}>Turn on</Button>
        </Row>
      </Show>
      <Firebase projectId={props.project.id} />
      {/* A pipeline whose file names an account of its own. */}
      <For
        each={answer(asked)?.overrides ?? []}
        keyed={(own) => `${own.pipeline_id} ${own.store}`}
      >
        {(own) => (
          <Row
            title={own().pipeline_name}
            meta={joinMeta(
              own().store === 'app_store' ? STORES.appStore : STORES.play,
              own().detail,
            )}
            href={links.pipeline(props.project.id, own().pipeline_id)}
          />
        )}
      </For>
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
