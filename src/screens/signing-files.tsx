// The certificates and keystores an app's pipelines sign with.
import type { Project, SigningIdentity } from '@oore/client/models'
import { listSigningIdentitiesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { signingDeletion } from '../data/credentials'
import { identityLine, usedBy } from '../data/signing'
import { useSigningActions } from '../data/signing-actions'
import { nowSeconds } from '../data/time'
import { joinMeta } from '../data/words'
import { Empty, Menu, Row, Section } from '../kit'
import { useActionRunner, useAskedToAdd } from './screen-helpers'
import { SigningSheet } from './signing-sheet'

export function SigningFiles(props: { project: Project }) {
  const runner = useActionRunner()
  const signing = useSigningActions(() => props.project.id)
  const library = useQuery(() =>
    optional(
      listSigningIdentitiesOptions({
        client: client(),
        path: { project_id: props.project.id },
      }),
    ),
  )
  const identities = () => answer(library)?.identities ?? []
  /** The sheet is open: adding ('new') or replacing one identity's files. */
  const [sheet, setSheet] = createSignal<SigningIdentity | 'new'>()
  const replaced = () => {
    const target = sheet()
    return target === 'new' ? undefined : target
  }
  useAskedToAdd(() => setSheet('new'), 'signing')
  const remove = (identity: SigningIdentity) => {
    const { consequence, force } = signingDeletion(identity)
    return runner.confirmAndRun(
      {
        title: `Delete ${identity.name}?`,
        consequence,
        verb: force ? 'Delete anyway' : 'Delete',
        danger: true,
      },
      () => signing.remove.mutate({ identityId: identity.id, force }),
      {
        done: `${identity.name} is deleted`,
        failed: `Could not delete ${identity.name}`,
      },
    )
  }

  return (
    <Section
      title="Signing files"
      action={{
        verb: 'Add signing',
        icon: 'plus',
        onAct: () => {
          setSheet('new')
        },
      }}
    >
      <Show when={answer(library) && identities().length === 0}>
        <Empty title="No signing files yet" />
      </Show>
      <For each={identities()} keyed={(identity) => identity.id}>
        {(identity) => {
          const line = createMemo(() => identityLine(identity(), nowSeconds()))
          const users = () => usedBy(identity())
          return (
            <Row
              state={line().bad ? 'bad' : undefined}
              title={identity().name}
              meta={joinMeta(
                line().text,
                users().length > 0 && `Used by ${users().join(', ')}`,
              )}
              at={identity().updated_at}
            >
              <Menu
                label={`${identity().name} actions`}
                items={[
                  {
                    title: 'Replace files',
                    onAct: () => {
                      setSheet(identity())
                    },
                  },
                  { title: 'Delete', onAct: () => void remove(identity()) },
                ]}
              />
            </Row>
          )
        }}
      </For>
      <SigningSheet
        open={sheet() !== undefined}
        project={props.project}
        replaces={replaced()}
        onClose={() => setSheet(undefined)}
      />
    </Section>
  )
}
