// The secrets of the organization, an app or one pipeline: add, replace,
// delete. An app also shows the ones it gets from the organization.
import type { Credential } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import type { Known } from '../data/credential-actions'
import {
  isSecret,
  ownFirst,
  scopeOf,
  secretLine,
  type SecretScope,
} from '../data/credentials'
import { useSecrets } from '../data/secret-actions'
import { secretNameError } from '../data/store-keys'
import {
  Empty,
  Field,
  Menu,
  Mono,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { useCredentialRemoval } from './credential-removal'
import { Unread } from './empty-states'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'
import { sharedRow } from './shared-badge'

export function Secrets(props: {
  /** Where a new one goes. */
  scope: SecretScope
  known: Known
}) {
  const overlays = useOverlays()
  const actions = useSecrets()
  const inApp = () => props.scope !== 'instance'
  const remove = useCredentialRemoval(props.known, inApp)
  const secrets = createMemo(() => {
    const { scope } = props
    const all = ownFirst(props.known.all())
    // A pipeline shows its own, also a Google account it was given.
    return scope !== 'instance' && 'pipelineId' in scope
      ? all.filter((each) => each.pipeline_id === scope.pipelineId)
      : all.filter(isSecret)
  })
  const sheet = useSheetDraft<{
    /** The one being replaced, absent while a new one is typed. */
    editing: Credential | undefined
    name: string
    value: string
  }>(actions.add, actions.replace)
  const editing = () => sheet.draft()?.editing
  const open = (secret?: Credential) =>
    sheet.open({ editing: secret, name: secret?.name ?? '', value: '' })
  useAskedToAdd(() => open(), 'secret')
  const save = async () => {
    const draft = sheet.draft()
    if (!draft) return
    const name = draft.name.trim()
    const wrong = secretNameError(name)
    if (wrong) return sheet.refuse('name', wrong)
    if (draft.value === '') return sheet.refuse('value', 'Add the value')
    const { value } = draft
    await sheet.submit(
      () =>
        draft.editing
          ? actions.replace.mutate({
              scope: scopeOf(draft.editing),
              name,
              value,
            })
          : actions.add.mutate({ scope: props.scope, name, value }),
      () => overlays.notify(`${name} ${draft.editing ? 'replaced' : 'added'}`),
    )
  }

  return (
    <Section
      title="Secrets"
      action={{ verb: 'Add secret', icon: 'plus', onAct: () => open() }}
    >
      <Show when={props.known.came() && secrets().length === 0}>
        <Empty title="No secrets yet" />
      </Show>
      <Show when={props.known.askAgain()}>
        {(again) => <Unread title="Secrets did not load" onRetry={again()} />}
      </Show>
      <For each={secrets()} keyed={(secret) => secret.id}>
        {(secret) => {
          const shared = () => sharedRow(secret(), inApp())
          return (
            <Row
              title={<Mono>{secret().name}</Mono>}
              meta={secretLine(secret())}
              badge={shared()?.badge}
              href={shared()?.href}
              at={secret().updated_at}
            >
              <Show when={!shared()}>
                <Menu
                  label={`${secret().name} actions`}
                  items={[
                    { title: 'Replace', onAct: () => open(secret()) },
                    { title: 'Delete', onAct: () => void remove(secret()) },
                  ]}
                />
              </Show>
            </Row>
          )
        }}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title={editing() ? `Replace ${editing()?.name}` : 'Add secret'}
        verb="Save"
        pending={actions.add.isPending || actions.replace.isPending}
        error={sheet.error(
          editing() ? actions.replace : actions.add,
          'Could not save the secret',
        )}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Show when={!editing()}>
          <Field
            kind="code"
            label="Name"
            value={sheet.draft()?.name ?? ''}
            error={sheet.wrong('name')}
            onChange={sheet.field('name')}
          />
        </Show>
        <Field
          kind="secret"
          label="Value"
          value={sheet.draft()?.value ?? ''}
          error={sheet.wrong('value')}
          onChange={sheet.field('value')}
        />
      </Sheet>
    </Section>
  )
}
