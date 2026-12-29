// Saving general settings. Each kind of answer has its own endpoint, and
// only what changed is sent.
import type {
  AiSettingsTestResponse,
  InstancePreferences,
  RuntimeMode,
  UpdateAiSettingsRequest,
} from '@oore/client/models'
import {
  configureExternalAccessOidc,
  testAiSettings,
  testOidcConnection,
  updateAiSettings,
  updateExternalAccessNetworkSettings,
  updateExternalAccessTrustedProxySettings,
  updateInstancePreferences,
} from '@oore/client/operations'
import { client } from './client'
import {
  aiBody,
  networkBody,
  oidcBody,
  preferencesBody,
  proxyBody,
  unsaved,
  withoutAiKey,
  type GeneralEdit,
  type NetworkEdit,
  type SignInEdit,
} from './general'
import { mutateAction, mutateActionSettled } from './refresh'

export function useGeneralActions() {
  const save = mutateActionSettled(
    async (sent: {
      preferences: InstancePreferences
      before: GeneralEdit
      now: GeneralEdit
    }) => {
      const count = unsaved(sent.before, sent.now)
      if (count.preferences > 0) {
        await updateInstancePreferences({
          client: client(),
          body: preferencesBody(sent.preferences, sent.now),
        })
      }
      if (count.ai > 0) {
        await updateAiSettings({ client: client(), body: aiBody(sent.now) })
      }
    },
    'Instance Settings',
    'Runners',
  )
  const forgetAiKey = mutateAction(
    (provider: UpdateAiSettingsRequest['provider']) =>
      updateAiSettings({ client: client(), body: withoutAiKey(provider) }),
    'Instance Settings',
  )
  const network = mutateAction(
    (edit: NetworkEdit) =>
      updateExternalAccessNetworkSettings({
        client: client(),
        body: networkBody(edit),
      }),
    'Instance Settings',
    'Runners',
  )
  const signIn = mutateActionSettled(
    async (sent: { preferences: InstancePreferences; edit: SignInEdit }) => {
      const { edit, preferences } = sent
      if (edit.mode === 'trusted_proxy') {
        await updateExternalAccessTrustedProxySettings({
          client: client(),
          body: proxyBody(edit),
        })
      } else {
        await configureExternalAccessOidc({
          client: client(),
          body: oidcBody(edit),
        })
      }
      if (edit.mode !== preferences.remote_auth_mode) {
        await updateInstancePreferences({
          client: client(),
          body: {
            key_storage_mode: preferences.key_storage_mode,
            remote_auth_mode: edit.mode,
          },
        })
      }
    },
    'Instance Settings',
    'Runners',
  )
  /** Turning external access on or off signs everyone out. */
  const reach = mutateAction(
    (sent: {
      preferences: Pick<
        InstancePreferences,
        'key_storage_mode' | 'remote_auth_mode'
      >
      mode: RuntimeMode
    }) =>
      updateInstancePreferences({
        client: client(),
        body: {
          key_storage_mode: sent.preferences.key_storage_mode,
          remote_auth_mode: sent.preferences.remote_auth_mode,
          runtime_mode: sent.mode,
        },
      }),
    'Instance Settings',
    'Runners',
  )
  /** While builds are paused, new ones wait in the queue of every runner. */
  const pause = mutateAction(
    (sent: {
      preferences: Pick<InstancePreferences, 'key_storage_mode'>
      paused: boolean
    }) =>
      updateInstancePreferences({
        client: client(),
        body: {
          key_storage_mode: sent.preferences.key_storage_mode,
          direct_macos_runner_paused: sent.paused,
        },
      }),
    'Instance Settings',
    'Runners',
    'Builds',
  )
  /** Asks the sign-in provider whether it is there and what it is called. */
  const testSignIn = mutateAction((issuer: string) =>
    testOidcConnection({ client: client(), body: { issuer_url: issuer } }),
  )
  /** Asks the AI one small thing, with the settings as they are saved. */
  const testAi = mutateAction<void, AiSettingsTestResponse>(() =>
    testAiSettings({ client: client() }),
  )
  return {
    forgetAiKey,
    network,
    pause,
    reach,
    save,
    signIn,
    testAi,
    testSignIn,
  }
}
