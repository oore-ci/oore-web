// The secrets of an app or one pipeline, and adding one. An app also shows the
// ones it shares with every other.
import { createMemo, For, Show } from 'solid-js'
import type { Known } from '../data/credential-actions'
import { isSecret, ownFirst, type SecretScope } from '../data/credentials'
import { useSecretAdding } from '../data/secret-actions'
import { secretNameError } from '../data/store-keys'
import { Empty, Field, Section, Sheet, useOverlays } from '../kit'
import { CredentialRow } from './credential-row'
import { Unread } from './empty-states'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'

/** Adding a secret, for a button and `?add=secret`. */
export function useSecretSheet(scope: () => SecretScope) {
  const overlays = useOverlays()
  const adding = useSecretAdding()
  const sheet = useSheetDraft<{ name: string; value: string }>(adding)
  const open = () => sheet.open({ name: '', value: '' })
  useAskedToAdd(open, 'secret')
  const save = async () => {
    const draft = sheet.draft()
    if (!draft) return
    const name = draft.name.trim()
    const wrong = secretNameError(name)
    if (wrong) return sheet.refuse('name', wrong)
    if (draft.value === '') return sheet.refuse('value', 'Add the value')
    await sheet.submit(
      () => adding.mutate({ scope: scope(), name, value: draft.value }),
      () => overlays.notify(`${name} added`),
    )
  }
  return {
    open,
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title="Add secret"
        verb="Save"
        pending={adding.isPending}
        error={sheet.error(adding, 'Could not save the secret')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="code"
          label="Name"
          value={sheet.draft()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Field
          kind="secret"
          label="Value"
          value={sheet.draft()?.value ?? ''}
          error={sheet.wrong('value')}
          onChange={sheet.field('value')}
        />
      </Sheet>
    ),
  }
}

export function Secrets(props: {
  /** Where a new one goes. */
  scope: Exclude<SecretScope, 'instance'>
  /** The app it is seen from. */
  projectId: string
  known: Known
}) {
  const adding = useSecretSheet(() => props.scope)
  const secrets = createMemo(() => {
    const { scope } = props
    const all = ownFirst(props.known.all())
    // A pipeline shows its own, also a Google account it was given.
    return 'pipelineId' in scope
      ? all.filter((each) => each.pipeline_id === scope.pipelineId)
      : all.filter(isSecret)
  })
  return (
    <Section
      title="Secrets"
      action={{ verb: 'Add secret', icon: 'plus', onAct: adding.open }}
    >
      <Show when={props.known.came() && secrets().length === 0}>
        <Empty title="No secrets yet" />
      </Show>
      <Show when={props.known.askAgain()}>
        {(again) => <Unread title="Secrets did not load" onRetry={again()} />}
      </Show>
      <For each={secrets()} keyed={(secret) => secret.id}>
        {(secret) => (
          <CredentialRow
            credential={secret()}
            known={props.known}
            projectId={props.projectId}
          />
        )}
      </For>
      <adding.Sheet />
    </Section>
  )
}
