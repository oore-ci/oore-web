// Where a finished build can go: testers, a link, and each store. The row is
// there before the store is connected, and its sheet asks for what is missing
// on the way.
import type {
  Artifact,
  BuildDetailResponse,
  Release,
  ReleaseStore,
  StoreProblem,
} from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import { useAppActions } from '../data/app-actions'
import { appOf } from '../data/builds'
import { copyText } from '../data/files'
import { installs } from '../data/installs'
import { links } from '../data/links'
import { useTracks } from '../data/promotion-actions'
import {
  APPLE_PLACES,
  isGradual,
  isTestflight,
  newSend,
  playPlaces,
  sendAsk,
  STORE_NAMES,
  storeRows,
  type SendEdit,
  type SendStep,
  type StoreRow,
} from '../data/sending'
import { useSendToStore } from '../data/sending-actions'
import { nowSeconds } from '../data/time'
import {
  Button,
  Callout,
  Field,
  Row,
  Section,
  Sheet,
  useOverlays,
  type MenuItem,
} from '../kit'
import { ShareLink, useTesters } from './build-share'
import { useSheetDraft } from './screen-helpers'
import { SigningSheet } from './signing-sheet'
import {
  ConnectFields,
  newConnect,
  useStoreConnect,
  type ConnectEdit,
} from './store-connect'
import { FixButton } from './store-trouble'

/** What builds the file Google Play takes, in the workflow or by itself. */
const BUNDLE = 'flutter build appbundle --release'

interface Draft extends SendEdit, ConnectEdit {
  /** The app has no account for the store yet, so the sheet asks for one. */
  connects: boolean
}

export function useSendTo(given: {
  detail: () => BuildDetailResponse
  files: () => ReadonlyArray<Artifact>
  releases: () => ReadonlyArray<Release>
  /** May send builds of this app. */
  may: () => boolean
  /** May also give the app its accounts and signing files. */
  manages: () => boolean
}) {
  const overlays = useOverlays()
  const build = () => given.detail().build
  const app = () => ({ id: build().project_id, name: appOf(build()).name })
  const testers = useTesters(build, given.may)
  const [linking, setLinking] = createSignal(false)
  const [bundling, setBundling] = createSignal(false)
  const [signing, setSigning] = createSignal(false)

  const actions = useAppActions(() => app().id)
  const connect = useStoreConnect({
    app,
    actions,
    draft: () => sheet.draft(),
  })
  const send = useSendToStore(() => build().id)
  const sheet = useSheetDraft<Draft>(
    ...connect.parts,
    actions.checkAppStore,
    actions.checkPlay,
    send,
  )
  /** What the store said to a new account, before anything is sent. */
  const [problem, setProblem] = createSignal<StoreProblem>()
  const tracks = useTracks(() => app().id)

  const rows = () =>
    storeRows(
      given.releases(),
      given.detail().destinations ?? [],
      given.detail().retries ?? [],
      links,
      nowSeconds(),
    )
  const at = (store: ReleaseStore) =>
    given.detail().destinations?.find((each) => each.store === store)
  const connected = (store: ReleaseStore) =>
    at(store)?.state !== 'not_connected'
  const open = (store: ReleaseStore) => {
    setProblem(undefined)
    sheet.open({
      ...newConnect(store, at(store)?.app_id ?? undefined),
      ...newSend(store, tracks.environments()),
      connects: !connected(store),
    })
  }
  const patch = (part: Partial<Draft>) => {
    setProblem(undefined)
    sheet.patch(part)
  }
  /** Stores the account and asks the store about it. False when it refuses. */
  const connects = async (): Promise<boolean> => {
    const saved = await connect.save((picked) => sheet.patch({ picked }))
    const said = await connect.ask(saved)
    if (said.ok) return true
    setProblem(said.problem ?? { code: 'other', message: said.message })
    return false
  }
  const done = async () => {
    const draft = sheet.draft()
    if (!draft) return
    if (draft.connects) {
      if (sheet.stopped(connect.wrong())) return
      // What went wrong stands in the sheet.
      if (!(await connects().catch(() => false))) return
    }
    await sheet.submit(
      () => send.mutate(sendAsk(draft.store, draft)),
      () => overlays.notify(`On its way to ${STORE_NAMES[draft.store]}`),
    )
  }
  const does = (row: StoreRow): (() => void) | undefined => {
    const { step, store } = row
    if (step === 'send') {
      return given.may() && (connected(store) || given.manages())
        ? () => open(store)
        : undefined
    }
    if (step === 'bundle') return () => setBundling(true)
    return step === 'signing' && given.manages()
      ? () => setSigning(true)
      : undefined
  }
  const linkable = () =>
    given.may() && given.files().some((file) => installs(file, nowSeconds()))
  const any = () => testers.any() || linkable() || rows().length > 0

  return {
    /** The same, for the command bar. */
    finds: (): Array<MenuItem> => [
      ...(testers.offers()
        ? [{ title: 'Send to testers', onAct: testers.open }]
        : []),
      ...(linkable()
        ? [{ title: 'Make install link', onAct: () => void setLinking(true) }]
        : []),
      ...rows().flatMap((row) => {
        const onAct = row.step === 'send' ? does(row) : undefined
        return onAct
          ? [{ title: `Send to ${STORE_NAMES[row.store]}`, onAct }]
          : []
      }),
    ],
    Section: () => (
      <Show when={any()}>
        <Section title={given.may() ? 'Send to' : 'Sent to'}>
          <testers.Row />
          <Show when={linkable()}>
            <Row title="Install link" meta="Opens on a phone, no account">
              <Button onClick={() => void setLinking(true)}>Make link</Button>
            </Row>
          </Show>
          <For each={rows()} keyed={(row) => row.key}>
            {(row) => (
              <Row
                title={row().title}
                meta={row().meta}
                href={row().href}
                badge={row().badge}
              >
                <Show when={does(row())}>
                  {(act) => (
                    <Button onClick={() => act()()}>
                      {VERBS[row().step ?? 'send']}
                    </Button>
                  )}
                </Show>
              </Row>
            )}
          </For>
        </Section>
      </Show>
    ),
    Sheets: () => (
      <>
        <testers.Sheet />
        <ShareLink
          open={linking()}
          build={build()}
          files={[...given.files()]}
          onClose={() => setLinking(false)}
        />
        <Sheet
          open={sheet.isOpen()}
          title={`Send #${build().build_number} to ${STORE_NAMES[sheet.draft()?.store ?? 'google_play']}`}
          verb={sheet.draft()?.connects ? 'Connect and send' : 'Send'}
          pending={
            connect.saving() ||
            actions.checkAppStore.isPending ||
            actions.checkPlay.isPending ||
            send.isPending
          }
          error={sheet.error(
            connect.failed() ??
              [actions.checkAppStore, actions.checkPlay, send].find(
                (each) => each.isError,
              ),
            'Could not send the build',
          )}
          onClose={sheet.close}
          onDone={() => void done()}
        >
          <Show when={sheet.draft()?.connects}>
            <ConnectFields
              connect={connect}
              draft={sheet.draft()}
              wrong={sheet.wrong}
              onType={patch}
              named={Boolean(at(sheet.draft()?.store ?? 'google_play')?.app_id)}
            />
          </Show>
          <Show when={problem()}>
            {(said) => (
              <Row
                wrap
                state="bad"
                title={said().message}
                meta={said().account}
              >
                <FixButton problem={said()} />
              </Row>
            )}
          </Show>
          <Show when={sheet.draft()}>
            {(draft) => (
              <Show
                when={draft().store === 'google_play'}
                fallback={
                  <>
                    <Field
                      kind="select"
                      label="Goes to"
                      value={draft().track}
                      options={APPLE_PLACES}
                      onChange={sheet.field('track')}
                    />
                    <Show when={isTestflight(draft())}>
                      <Field
                        kind="text"
                        label="TestFlight group (optional)"
                        value={draft().groups}
                        onChange={sheet.field('groups')}
                      />
                    </Show>
                  </>
                }
              >
                <Field
                  kind="select"
                  label="Track"
                  value={draft().track}
                  options={playPlaces(tracks.environments())}
                  onChange={sheet.field('track')}
                />
                <Show when={isGradual(draft())}>
                  <Field
                    kind="number"
                    label="People who get it first"
                    unit="%"
                    value={draft().percent}
                    onChange={sheet.field('percent')}
                  />
                </Show>
                <Field
                  kind="toggle"
                  label="Keep it as a draft"
                  value={draft().held}
                  onChange={sheet.field('held')}
                />
              </Show>
            )}
          </Show>
        </Sheet>
        <Sheet
          open={bundling()}
          title="Google Play needs an App Bundle"
          verb="Close"
          reads
          onClose={() => setBundling(false)}
          onDone={() => setBundling(false)}
        >
          <Callout
            is="none"
            title="Build it with this command, then run again"
            code={BUNDLE}
            acts={[
              { verb: 'Copy', onAct: () => void copyText(BUNDLE) },
              {
                verb: 'Open pipeline',
                href: links.pipeline(app().id, build().pipeline_id),
              },
            ]}
          />
        </Sheet>
        <SigningSheet
          open={signing()}
          project={app()}
          onClose={() => setSigning(false)}
        />
      </>
    ),
  }
}

const VERBS = {
  send: 'Send',
  bundle: 'See how',
  signing: 'Add signing',
} satisfies Record<SendStep, string>
