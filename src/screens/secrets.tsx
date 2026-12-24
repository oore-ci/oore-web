// The secrets of the instance, an app or one pipeline: add, replace, delete.
import { For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { useSecrets, type SecretScope } from '../data/secret-actions'
import { ago, nowSeconds } from '../data/time'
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
import { useActionRunner, useAskedToAdd, useSheetDraft } from './screen-helpers'

export function Secrets(props: {
  scope: SecretScope
  /** A secret another section of the page already shows. */
  except?: string
}) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useSecrets(() => props.scope)
  const secrets = () =>
    (answer(actions.listed)?.secrets ?? []).filter(
      (secret) => secret.name !== props.except,
    )
  /** The secret being replaced, or '' while a new one is typed. */
  const sheet = useSheetDraft<{
    editing: string
    name: string
    value: string
  }>(actions.add, actions.replace)
  const open = (secret: string) =>
    sheet.open({ editing: secret, name: secret, value: '' })
  useAskedToAdd(() => open(''), 'secret')
  const save = async () => {
    const draft = sheet.draft()
    if (!draft) return
    const name = draft.name.trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      return sheet.refuse('name', 'Use letters, digits and _ only')
    }
    if (draft.value === '') return sheet.refuse('value', 'Add the value')
    await sheet.submit(
      () =>
        draft.editing
          ? actions.replace.mutate({ name: draft.editing, value: draft.value })
          : actions.add.mutate({
              name: draft.name.trim(),
              value: draft.value,
            }),
      () => overlays.notify(`${name} ${draft.editing ? 'replaced' : 'added'}`),
    )
  }
  const remove = (secret: string) =>
    runner.confirmAndRun(
      {
        title: `Delete ${secret}?`,
        consequence: 'Builds that read it fail until it is added again.',
        verb: 'Delete secret',
        danger: true,
      },
      () => actions.remove.mutate(secret),
      {
        done: `${secret} is deleted`,
        failed: `Could not delete ${secret}`,
      },
    )

  return (
    <Section
      title="Secrets"
      action={{ verb: 'Add secret', icon: 'plus', onAct: () => open('') }}
    >
      <Show when={actions.listed.isSuccess && secrets().length === 0}>
        <Empty title="No secrets yet" />
      </Show>
      <For each={secrets()} keyed={(secret) => secret.name}>
        {(secret) => (
          <Row
            title={<Mono>{secret().name}</Mono>}
            meta={`Changed ${ago(nowSeconds() - secret().updated_at)}`}
          >
            <Menu
              label={`${secret().name} actions`}
              items={[
                { title: 'Replace', onAct: () => open(secret().name) },
                { title: 'Delete', onAct: () => void remove(secret().name) },
              ]}
            />
          </Row>
        )}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title={
          sheet.draft()?.editing
            ? `Replace ${sheet.draft()?.editing}`
            : 'Add secret'
        }
        verb="Save"
        pending={actions.add.isPending || actions.replace.isPending}
        error={sheet.error(
          sheet.draft()?.editing ? actions.replace : actions.add,
          'Could not save the secret',
        )}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Show when={!sheet.draft()?.editing}>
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
