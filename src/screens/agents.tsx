// AI and agents: how an agent connects to this Oore, and what explains a
// failed build.
import type { AiSettings, InstancePreferences } from '@oore/client/models'
import {
  getAiSettingsOptions,
  getInstancePreferencesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, Show } from 'solid-js'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import {
  AI,
  aiError,
  aiSaid,
  aiUse,
  CHATGPT_TOKENS,
  CODEX_GUIDE,
  CRASH_SENT,
  generalEdit,
  keyKept,
  keyWord,
  PROVIDERS,
  sendsCrashes,
  unsaved,
  withProvider,
  type GeneralEdit,
} from '../data/general'
import { useGeneralActions } from '../data/general-actions'
import { session } from '../data/session'
import { Button, Copy, Field, Page, Row, Section } from '../kit'
import { useActionRunner, useUnsavedDraft } from './screen-helpers'

function AgentsPage(props: {
  preferences: InstancePreferences
  ai: AiSettings | undefined
}) {
  const runner = useActionRunner()
  const actions = useGeneralActions()
  const before = createMemo(() => generalEdit(props.preferences, props.ai))
  const { now, set, discard } = useUnsavedDraft<GeneralEdit>(before, AI)
  const changes = () => {
    const count = unsaved(before(), now())
    return count.preferences + count.ai
  }
  const address = () =>
    new URL('/mcp', session().instance.baseUrl || location.origin).href
  const kept = () => keyKept(props.ai, now().provider)
  const chatgpt = () => now().provider === 'chatgpt'
  const pickProvider = (provider: GeneralEdit['provider']) => {
    const next = withProvider(provider, props.ai)
    set('provider')(next.provider)
    set('model')(next.model)
    set('key')(next.key)
  }
  const [asked, setAsked] = createSignal(false)
  /** Said once somebody tried to save, and gone when it is put right. */
  const wrong = (key: keyof GeneralEdit) => {
    const stops = asked() ? aiError(now(), kept()) : undefined
    return stops?.[0] === key ? stops[1] : undefined
  }
  const send = () => {
    if (aiError(now(), kept())) {
      setAsked(true)
      return undefined
    }
    const save = async () => {
      await actions.save.mutate({
        preferences: props.preferences,
        before: before(),
        now: now(),
      })
      discard()
    }
    const says = { done: 'Saved', failed: 'Could not save' }
    return sendsCrashes(before(), now())
      ? runner.confirmAndRun(
          {
            title: 'Let AI read crashes?',
            consequence: CRASH_SENT,
            verb: 'Save',
          },
          save,
          says,
        )
      : runner.run(save, says)
  }

  const forgetAiKey = () =>
    runner.confirmAndRun(
      {
        title: `Remove the ${keyWord(props.ai?.provider)}?`,
        consequence: 'Failed builds are not explained until you add another.',
        verb: 'Remove',
        danger: true,
      },
      () => actions.forgetAiKey.mutate(props.ai?.provider),
      {
        done: `The ${keyWord(props.ai?.provider)} is removed`,
        failed: 'Could not remove the key',
      },
    )

  const checkAi = () =>
    runner.run(() => actions.testAi.mutate(), {
      describe: aiSaid,
      failed: 'Could not ask the AI',
    })

  return (
    <Page
      title="AI and agents"
      unsaved={{
        count: changes(),
        pending: actions.save.isPending,
        onDiscard: discard,
        onSave: () => void send(),
      }}
    >
      <Section title="Connect an agent">
        <Field
          kind="toggle"
          label="MCP server"
          value={now().mcp}
          onChange={set('mcp')}
        />
        <Show when={before().mcp}>
          <Row title="URL">
            <Copy value={address()} label="URL" />
          </Row>
          <Row title="API token">
            <Button quiet href="/settings/api-tokens?add=1">
              Create token
            </Button>
          </Row>
        </Show>
      </Section>
      <Show when={props.ai}>
        <Section
          title="AI explanations"
          aside={aiUse(props.ai)}
          action={
            props.ai?.enabled && unsaved(before(), now()).ai === 0
              ? {
                  verb: 'Test',
                  pending: actions.testAi.isPending,
                  onAct: () => void checkAi(),
                }
              : undefined
          }
          rest={
            props.ai?.has_api_key && unsaved(before(), now()).ai === 0
              ? {
                  verb: `Remove ${keyWord(props.ai.provider)}`,
                  icon: 'trash',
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
              onChange={pickProvider}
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
              label={chatgpt() ? 'Access token' : 'API key'}
              stored={kept()}
              value={now().key}
              error={wrong('key')}
              onChange={set('key')}
            />
            <Field
              kind="toggle"
              label="Explain failed builds automatically"
              value={now().auto}
              onChange={set('auto')}
            />
            <Field
              kind="toggle"
              label="Explain crashes from Firebase"
              value={now().crashes}
              onChange={set('crashes')}
            />
            <Show when={chatgpt()}>
              <Row title="Get a token in ChatGPT" href={CHATGPT_TOKENS} />
              <Row title="Install Codex on the server" href={CODEX_GUIDE} />
            </Show>
          </Show>
        </Section>
      </Show>
    </Page>
  )
}

export default function Agents() {
  const preferences = useQuery(() =>
    scoped(getInstancePreferencesOptions({ client: client() })),
  )
  const ai = useQuery(() =>
    optional(getAiSettingsOptions({ client: client() })),
  )
  // The page waits for both so its fields do not jump, and opens without
  // the second when it fails.
  const loaded = () => {
    const first = preferences.data?.preferences
    const second = ai.data
    return first ? { first, second } : undefined
  }
  return (
    <Show when={loaded()}>
      {(all) => (
        <AgentsPage preferences={all().first} ai={all().second ?? undefined} />
      )}
    </Show>
  )
}
