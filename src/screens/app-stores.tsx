// The stores an app publishes to: one row each, with how its last check went.
import type {
  Project,
  ReleaseStore,
  StoreReadStatus,
} from '@oore/client/models'
import { getProjectStoresOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { answer } from '../data/answer'
import type { useAppActions } from '../data/app-actions'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  accountName,
  disconnection,
  lastUse,
  sharedInstead,
  uploadsOff,
} from '../data/credentials'
import { vitalsOf } from '../data/health'
import { links } from '../data/links'
import { pollNow } from '../data/live'
import { isReading, readLine, rowState, statusOf } from '../data/store-status'
import { READING_MS, useVitals } from '../data/use-vitals'
import { STORE_NAMES } from '../data/sending'
import { joinMeta } from '../data/words'
import {
  Bad,
  Button,
  Menu,
  Row,
  Section,
  Sheet,
  useOverlays,
  type Act,
  type MenuItem,
} from '../kit'
import { useStoreCheck } from './app-health'
import { useActionRunner, useSheetDraft } from './screen-helpers'
import {
  ConnectFields,
  newConnect,
  playConnection,
  useStoreConnect,
  type ConnectEdit,
} from './store-connect'
import { FixButton, InstallsTrouble, useDetails } from './store-trouble'

type Actions = ReturnType<typeof useAppActions>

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
  const read = useStoreCheck(() => props.project.id)
  const vitals = useVitals()
  const measured = () =>
    vitalsOf(
      vitals.isSuccess ? (answer(vitals)?.apps ?? []) : [],
      props.project.id,
      'google_play',
    )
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
  /** The account in use, unless it was deleted: then another is wanted. */
  const account = () =>
    play()?.service_account_secret_present ? play()?.credential_id : undefined
  const connect = useStoreConnect({
    app: () => props.project,
    actions: props.actions,
    draft: () => sheet.draft(),
    used: () =>
      sheet.draft()?.store === 'google_play'
        ? {
            id: account() ?? undefined,
            name: play()?.service_account_secret ?? '',
          }
        : { id: appStore()?.key.id, name: '' },
  })
  const { known, accounts } = connect
  const sheet = useSheetDraft<ConnectEdit>(...connect.parts)
  const open = (store: ReleaseStore) =>
    sheet.open(
      newConnect(
        store,
        (store === 'app_store'
          ? appStore()?.bundle_id
          : play()?.package_name) ?? undefined,
        play()?.reports_bucket ?? undefined,
      ),
    )
  /**
   * Asks whether the account may publish. The app's row says what comes back,
   * like for the read that goes on beside it.
   */
  const ask = (saved: Parameters<typeof connect.ask>[0]) =>
    connect.ask(saved).catch(() => undefined)
  const save = async () => {
    const store = sheet.draft()?.store
    if (!store || sheet.stopped(connect.wrong())) return
    await sheet.submit(
      async () => {
        void ask(await connect.save((picked) => sheet.patch({ picked })))
      },
      () => overlays.notify(`${STORE_NAMES[store]} connected`),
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
        if (google)
          void ask(playConnection(google.package_name, account() ?? ''))
        act.onAct?.()
      },
    }
  }
  const keyOf = (store: ReleaseStore) => {
    const id =
      store === 'app_store' ? appStore()?.key.id : play()?.credential_id
    return known.all().find((each) => each.id === id)
  }
  const disconnect = (store: ReleaseStore) => {
    const name = STORE_NAMES[store]
    const key = keyOf(store)
    const publishing = (answer(asked)?.uploads ?? []).filter(
      (upload) => upload.enabled && upload.store === store,
    )
    const goes = key && lastUse(key, store) ? key.id : undefined
    return runner.confirmAndRun(
      disconnection(
        name,
        publishing.map((upload) => upload.pipeline_name),
        key,
        store,
      ),
      async () => {
        await (store === 'app_store'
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
      () =>
        props.actions.setPlay.mutate(playConnection(play()?.package_name, id)),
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
          ...playConnection(play()?.package_name, id),
          turn_on_uploads: true,
        }),
      {
        done: 'Uploads are on',
        failed: 'Could not turn the uploads on',
      },
    )
  }
  const any = () => Boolean(appStore() ?? play())
  const menu = (store: ReleaseStore): Array<MenuItem> => [
    { title: 'Change', onAct: () => open(store) },
    ...(store === 'google_play' && instead()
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
        actions={menu('app_store')}
        onOpen={() => open('app_store')}
      />
      <StoreRow
        title="Google Play"
        status={playStatus()}
        details={joinMeta(
          play()?.package_name,
          accountName(play()?.account) ?? play()?.service_account_secret,
          play()?.shared && 'Shared',
        )}
        actions={menu('google_play')}
        onOpen={() => open('google_play')}
      />
      <Show when={play()}>
        <InstallsTrouble
          apps={measured()}
          onChange={() => open('google_play')}
        />
      </Show>
      <Show when={off().length > 0}>
        <Row
          state="need"
          title={uploadsOff(off().map((upload) => upload.pipeline_name))}
        >
          <Button onClick={turnOn}>Turn on</Button>
        </Row>
      </Show>
      {/* A pipeline whose file names an account of its own. */}
      <For
        each={answer(asked)?.overrides ?? []}
        keyed={(own) => `${own.pipeline_id} ${own.store}`}
      >
        {(own) => (
          <Row
            title={`Pipeline ${own().pipeline_name}`}
            meta={joinMeta(STORE_NAMES[own().store], own().detail)}
            href={links.pipeline(props.project.id, own().pipeline_id)}
          />
        )}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title={STORE_NAMES[sheet.draft()?.store ?? 'app_store']}
        verb="Save"
        pending={connect.saving()}
        error={sheet.error(connect.failed(), 'Could not save the connection')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <ConnectFields
          connect={connect}
          draft={sheet.draft()}
          wrong={sheet.wrong}
          onType={sheet.patch}
        />
      </Sheet>
    </Section>
  )
}
