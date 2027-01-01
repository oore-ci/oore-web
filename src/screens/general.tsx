// General: who can reach this Oore and how they sign in.
import type {
  ExternalAccessNetworkSettings,
  ExternalAccessPreflightResponse,
  GetExternalAccessOidcResponse,
  InstancePreferences,
  TrustedProxySettingsPublic,
} from '@oore/client/models'
import {
  getExternalAccessNetworkSettingsOptions,
  getExternalAccessOidcOptions,
  getExternalAccessPreflightOptions,
  getExternalAccessTrustedProxySettingsOptions,
  getInstancePreferencesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import {
  blockers,
  networkEdit,
  networkError,
  networkLine,
  SIGN_INS,
  signInEdit,
  signInError,
  signInLine,
  type NetworkEdit,
  type SignInEdit,
} from '../data/general'
import { useGeneralActions } from '../data/general-actions'
import { endSession, session } from '../data/session'
import {
  Bad,
  Button,
  Field,
  Icon,
  Page,
  Row,
  Section,
  Sheet,
  useOverlays,
  type Act,
} from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

function GeneralPage(props: {
  preferences: InstancePreferences
  network: ExternalAccessNetworkSettings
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

  const address = createMemo(() => networkLine(props.network))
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
      ? {
          verb: remote() ? 'Turn off' : 'Turn on',
          pending: actions.reach.isPending,
          onAct: () => void reach(),
        }
      : undefined
  const checkSignIn = (issuer: string) =>
    runner.run(() => actions.testSignIn.mutate(issuer), {
      describe: (said) => `${new URL(said.discovered_issuer).host} answers`,
      failed: 'The sign-in provider did not answer',
    })
  /** A provider can be asked; a proxy only shows itself when someone comes. */
  const issuer = () =>
    owner() && props.preferences.remote_auth_mode === 'oidc'
      ? props.oidc?.issuer_url
      : undefined
  return (
    <Page title="General">
      <Section
        title="External access"
        aside={owner() ? undefined : remote() ? 'On' : 'Off'}
        action={reaching()}
      >
        <Row title="Public URL" meta={address()}>
          {address() ? undefined : 'Not set'}
          <Show when={owner()}>
            <Button quiet label="Edit the public URL" onClick={openNetwork}>
              <Icon name="edit" />
            </Button>
          </Show>
        </Row>
        <Row
          title="Sign-in"
          meta={signInLine(
            props.preferences.remote_auth_mode,
            props.oidc,
            props.proxy,
          )}
        >
          <Show when={issuer()}>
            {(at) => (
              <Button
                quiet
                pending={actions.testSignIn.isPending}
                onClick={() => void checkSignIn(at())}
              >
                Test
              </Button>
            )}
          </Show>
          <Show when={owner()}>
            <Button quiet label="Edit sign-in" onClick={openSignIn}>
              <Icon name="edit" />
            </Button>
          </Show>
        </Row>
        <For each={stops()} keyed={(check) => check.id}>
          {(check) => (
            <Row state="bad" title={check().label}>
              <Bad>{check().message}</Bad>
            </Row>
          )}
        </For>
      </Section>
      <Sheet
        open={netSheet.isOpen()}
        title="Public URL"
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
          label="Artifact download URL"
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
          label="Method"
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
            label="Trusted proxy IPs"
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
  const loaded = () => {
    const first = preferences.data?.preferences
    const second = network.data?.settings
    return first && second ? { first, second } : undefined
  }
  return (
    <Show when={loaded()}>
      {(all) => (
        <GeneralPage
          preferences={all().first}
          network={all().second}
          oidc={answer(oidc)}
          proxy={answer(proxy)?.settings}
          preflight={answer(preflight)}
        />
      )}
    </Show>
  )
}
