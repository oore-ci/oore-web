// The certificates and keystores an app's pipelines sign with.
import type { Project } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import type { Known } from '../data/credential-actions'
import { isSigning } from '../data/credentials'
import { Empty, Section } from '../kit'
import { CredentialRow } from './credential-row'
import { Unread } from './empty-states'
import { useAskedToAdd } from './screen-helpers'
import { SigningSheet } from './signing-sheet'

export function SigningFiles(props: { project: Project; known: Known }) {
  const [adding, setAdding] = createSignal(false)
  const open = () => void setAdding(true)
  useAskedToAdd(open, 'signing')
  const files = createMemo(() => props.known.all().filter(isSigning))
  return (
    <Section
      title="Signing files"
      action={{ verb: 'Add', says: 'Add signing', icon: 'plus', onAct: open }}
    >
      <Show when={props.known.came() && files().length === 0}>
        <Empty title="No signing files yet" />
      </Show>
      <Show when={props.known.askAgain()}>
        {(again) => (
          <Unread title="Signing files did not load" onRetry={again()} />
        )}
      </Show>
      <For each={files()} keyed={(file) => file.id}>
        {(file) => (
          <CredentialRow
            credential={file()}
            known={props.known}
            projectId={props.project.id}
          />
        )}
      </For>
      <SigningSheet
        open={adding()}
        project={props.project}
        onClose={() => setAdding(false)}
      />
    </Section>
  )
}
