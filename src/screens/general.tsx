// General: who can reach this Oore and how they sign in, then what agents
// and AI may do.
import type {
  AiSettings,
  ExternalAccessNetworkSettings,
  ExternalAccessPreflightResponse,
  GetExternalAccessOidcResponse,
  InstancePreferences,
  TrustedProxySettingsPublic,
} from '@oore/client/models'
import {
  getAiSettingsOptions,
  getExternalAccessNetworkSettingsOptions,
  getExternalAccessOidcOptions,
  getExternalAccessPreflightOptions,
  getExternalAccessTrustedProxySettingsOptions,
  getInstancePreferencesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import {
  aiError,
  aiSaid,
  aiUse,
  blockers,
  generalEdit,
  networkEdit,
  networkError,
  networkLine,
  PROVIDERS,
  SIGN_INS,
  signInEdit,
  signInError,
  signInLine,
  unsaved,
  type GeneralEdit,
  type NetworkEdit,
  type SignInEdit,
} from '../data/general'
import { useGeneralActions } from '../data/general-actions'
import { endSession, session } from '../data/session'
import {
  Bad,
  Field,
  Menu,
  Page,
  Row,
  Section,
  Sheet,
  useOverlays,
  type Act,
  type MenuItem,
} from '../kit'
import {
  useActionRunner,
  useSheetDraft,
  useUnsavedDraft,
} from './screen-helpers'

function GeneralPage(props: {
  preferences: InstancePreferences
  network: ExternalAccessNetworkSettings
  ai: AiSettings | undefined
  oidc: GetExternalAccessOidcResponse | undefined
  proxy: TrustedProxySettingsPublic | undefined
  preflight: ExternalAccessPreflightResponse | undefined
}) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useGeneralActions()
  const owner = () => session().role === 'owner'
  const remote = () => props.preferences.runtime_mode === 'remote'
  const stops = () => (remote() ? [] : blockers(props.preflight))

  const before = createMemo(() => generalEdit(props.preferences, props.ai))
  const address = createMemo(() => networkLine(props.network))
  const { now, set, discard } = useUnsavedDraft<GeneralEdit>(before)
  const changes = () => {
    const count = unsaved(before(), now())
    return count.preferences + count.ai
  }
  const [asked, setAsked] = createSignal(false)
  /** Said once somebody tried to save, and gone when it is put right. */
  const wrong = (key: keyof GeneralEdit) => {
    const stops = asked()
      ? aiError(now(), props.ai?.has_api_key ?? false)
      : undefined
    return stops?.[0] === key ? stops[1] : undefined
  }
  const send = () => {
    if (aiError(now(), props.ai?.has_api_key ?? false)) {
      setAsked(true)
      return undefined
    }
    return runner.run(
      async () => {
        await actions.save.mutate({
          preferences: props.preferences,
          before: before(),
          now: now(),
        })
        discard()
      },
      { done: 'General settings saved', failed: 'Could not save' },
    )
  }

  const forgetAiKey = () =>
    runner.confirmAndRun(
      {
        title: 'Remove the API key?',
        consequence:
          'Failed builds are not explained until you add another key.',
        verb: 'Remove',
        danger: true,
      },
      () => actions.forgetAiKey.mutate(props.ai?.provider),
      { done: 'The API key is removed', failed: 'Could not remove the key' },
    )

  const netSheet = useSheetDraft<NetworkEdit>(actions.network)
  const signInSheet = useSheetDraft<SignInEdit>(actions.signIn)
  const saveNetwork = async () => {
    const edit = netSheet.draft()
    if (!edit) return
    if (netSheet.stopped(networkError(edit))) return
    await netSheet.submit(
      () => actions.network.mutate(edit),
      () => overlays.notify('Address saved'),
    )
  }
  const saveSignIn = async () => {
    const edit = signInSheet.draft()
    if (!edit) return
    if (signInSheet.stopped(signInError(edit))) return
    await signInSheet.submit(
      () => actions.signIn.mutate({ preferences: props.preferences, edit }),
      () => overlays.notify('Sign-in saved'),
    )
  }
  const openNetwork = () => netSheet.open(networkEdit(props.network))
  const openSignIn = () =>
    signInSheet.open(
      signInEdit(props.preferences.remote_auth_mode, props.oidc, props.proxy),
    )
  const reach = () =>
    runner.confirmAndRun(
      {
        title: remote()
          ? 'Turn off external access?'
          : 'Turn on external access?',
        consequence: 'Everyone signs in again.',
        verb: remote() ? 'Turn off' : 'Turn on',
      },
      async () => {
        await actions.reach.mutate({
          preferences: props.preferences,
          mode: remote() ? 'local' : 'remote',
        })
        const { token } = session()
        if (token) endSession(token)
      },
      { failed: 'Could not change external access' },
    )
  const reaching = (): Act | undefined =>
    owner()
      ? { verb: remote() ? 'Turn off' : 'Turn on', onAct: () => void reach() }
      : undefined
  const edits = (
    title: string,
    onAct: () => void,
    more: Array<MenuItem> = [],
  ) =>
    owner() ? (
      <Menu
        label={`${title} actions`}
        items={[{ title: 'Edit', onAct }, ...more]}
      />
    ) : undefined
  const checkSignIn = (issuer: string) =>
    runner.run(() => actions.testSignIn.mutate(issuer), {
      describe: (said) => `${new URL(said.discovered_issuer).host} answers`,
      failed: 'The sign-in provider did not answer',
    })
  /** A provider can be asked; a proxy only shows itself when someone comes. */
  const signInChecks = () => {
    const issuer = props.oidc?.issuer_url
    return issuer && props.preferences.remote_auth_mode === 'oidc'
      ? [{ title: 'Check', onAct: () => void checkSignIn(issuer) }]
      : []
  }
  const checkAi = () =>
    runner.run(() => actions.testAi.mutate(), {
      describe: aiSaid,
      failed: 'Could not ask the AI',
    })

  return (
    <Page
      title="General"
      unsaved={{
        count: changes(),
        pending: actions.save.isPending,
        onDiscard: discard,
        onSave: () => void send(),
      }}
    >
      <Section
        title="External access"
        aside={owner() ? undefined : remote() ? 'On' : 'Off'}
        action={reaching()}
      >
        <Row title="Address" meta={address()}>
          {address() ? undefined : 'Not set'}
          {edits('Address', openNetwork)}
        </Row>
        <Row
          title="Sign-in"
          meta={signInLine(
            props.preferences.remote_auth_mode,
            props.oidc,
            props.proxy,
          )}
        >
          {edits('Sign-in', openSignIn, signInChecks())}
        </Row>
        <For each={stops()} keyed={(check) => check.id}>
          {(check) => (
            <Row state="bad" title={check().label}>
              <Bad>{check().message}</Bad>
            </Row>
          )}
        </For>
      </Section>
      <Section title="Automation">
        <Field
          kind="toggle"
          label="MCP server for agents"
          value={now().mcp}
          onChange={set('mcp')}
        />
        <Field
          kind="toggle"
          label="Pause builds on this Mac"
          value={now().paused}
          onChange={set('paused')}
        />
      </Section>
      <Show when={props.ai}>
        <Section
          title="AI explanations"
          aside={aiUse(props.ai)}
          action={
            props.ai?.enabled && unsaved(before(), now()).ai === 0
              ? {
                  verb: 'Test the AI',
                  pending: actions.testAi.isPending,
                  onAct: () => void checkAi(),
                }
              : undefined
          }
          rest={
            props.ai?.has_api_key && unsaved(before(), now()).ai === 0
              ? {
                  verb: 'Remove the API key',
                  plain: true,
                  pending: actions.forgetAiKey.isPending,
                  onAct: () => void forgetAiKey(),
                }
              : undefined
          }
        >
          <Field
            kind="toggle"
            label="Explain failed builds"
            value={now().ai}
            onChange={set('ai')}
          />
          <Show when={now().ai}>
            <Field
              kind="select"
              label="Provider"
              value={now().provider}
              options={PROVIDERS}
              onChange={set('provider')}
            />
            <Show when={now().provider === 'openai_compatible'}>
              <Field
                kind="code"
                label="Base URL"
                value={now().baseUrl}
                error={wrong('baseUrl')}
                onChange={set('baseUrl')}
              />
            </Show>
            <Field
              kind="code"
              label="Model"
              value={now().model}
              error={wrong('model')}
              onChange={set('model')}
              onEnter={() => void send()}
            />
            <Field
              kind="secret"
              label="API key"
              stored={props.ai?.has_api_key}
              value={now().key}
              error={wrong('key')}
              onChange={set('key')}
            />
            <Field
              kind="toggle"
              label="Explain without being asked"
              value={now().auto}
              onChange={set('auto')}
            />
          </Show>
        </Section>
      </Show>
      <Sheet
        open={netSheet.isOpen()}
        title="Address"
        verb="Save"
        pending={actions.network.isPending}
        error={netSheet.error(actions.network, 'Could not save the address')}
        onClose={netSheet.close}
        onDone={() => void saveNetwork()}
      >
        <Field
          kind="code"
          label="Public URL"
          placeholder="https://ci.team.dev"
          value={netSheet.draft()?.publicUrl ?? ''}
          error={netSheet.wrong('publicUrl')}
          onChange={netSheet.field('publicUrl')}
        />
        <Field
          kind="code"
          label="Allowed origins"
          value={netSheet.draft()?.origins ?? ''}
          error={netSheet.wrong('origins')}
          onChange={netSheet.field('origins')}
        />
        <Field
          kind="code"
          label="Downloads URL"
          value={netSheet.draft()?.artifactUrl ?? ''}
          error={netSheet.wrong('artifactUrl')}
          onChange={netSheet.field('artifactUrl')}
        />
      </Sheet>
      <Sheet
        open={signInSheet.isOpen()}
        title="Sign-in"
        verb="Save"
        pending={actions.signIn.isPending}
        error={signInSheet.error(actions.signIn, 'Could not save sign-in')}
        onClose={signInSheet.close}
        onDone={() => void saveSignIn()}
      >
        <Field
          kind="select"
          label="People sign in with"
          value={signInSheet.draft()?.mode ?? 'oidc'}
          options={SIGN_INS}
          onChange={signInSheet.field('mode')}
        />
        <Show
          when={signInSheet.draft()?.mode === 'trusted_proxy'}
          fallback={
            <>
              <Field
                kind="code"
                label="Issuer URL"
                value={signInSheet.draft()?.issuer ?? ''}
                error={signInSheet.wrong('issuer')}
                onChange={signInSheet.field('issuer')}
              />
              <Field
                kind="code"
                label="Client ID"
                value={signInSheet.draft()?.clientId ?? ''}
                error={signInSheet.wrong('clientId')}
                onChange={signInSheet.field('clientId')}
              />
              <Field
                kind="secret"
                label="Client secret"
                stored={props.oidc?.has_client_secret}
                value={signInSheet.draft()?.clientSecret ?? ''}
                onChange={signInSheet.field('clientSecret')}
              />
            </>
          }
        >
          <Field
            kind="code"
            label="Email header"
            value={signInSheet.draft()?.header ?? ''}
            error={signInSheet.wrong('header')}
            onChange={signInSheet.field('header')}
          />
          <Field
            kind="code"
            label="Proxy addresses"
            placeholder="10.0.0.0/8"
            value={signInSheet.draft()?.proxies ?? ''}
            error={signInSheet.wrong('proxies')}
            onChange={signInSheet.field('proxies')}
          />
          <Field
            kind="secret"
            label="Shared secret"
            stored={props.proxy?.has_shared_secret}
            value={signInSheet.draft()?.sharedSecret ?? ''}
            onChange={signInSheet.field('sharedSecret')}
          />
        </Show>
      </Sheet>
    </Page>
  )
}

export default function General() {
  const preferences = useQuery(() =>
    scoped(getInstancePreferencesOptions({ client: client() })),
  )
  const network = useQuery(() =>
    scoped(getExternalAccessNetworkSettingsOptions({ client: client() })),
  )
  const ai = useQuery(() =>
    optional(getAiSettingsOptions({ client: client() })),
  )
  const oidc = useQuery(() =>
    optional(getExternalAccessOidcOptions({ client: client() })),
  )
  const proxy = useQuery(() =>
    optional(
      getExternalAccessTrustedProxySettingsOptions({ client: client() }),
    ),
  )
  const preflight = useQuery(() =>
    optional(getExternalAccessPreflightOptions({ client: client() })),
  )
  // AI settings are optional; the page waits for them so its fields do not
  // jump, and opens without them when they fail.
  const loaded = () => {
    const first = preferences.data?.preferences
    const second = network.data?.settings
    const third = ai.data
    return first && second ? { first, second, third } : undefined
  }
  return (
    <Show when={loaded()}>
      {(all) => (
        <GeneralPage
          preferences={all().first}
          network={all().second}
          ai={all().third ?? undefined}
          oidc={answer(oidc)}
          proxy={answer(proxy)?.settings}
          preflight={answer(preflight)}
        />
      )}
    </Show>
  )
}
