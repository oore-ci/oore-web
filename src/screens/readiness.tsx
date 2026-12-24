// What the stores say about a submission, a row for each thing they check.
import type { StoreReadinessItem } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { findings } from '../data/readiness'
import { Row, Section } from '../kit'

export function Findings(props: {
  title: string
  items: ReadonlyArray<StoreReadinessItem>
  /** Leaves out what is fine, where there is no room to praise. */
  troubles?: boolean
  /** In a sheet, where a line cut short cannot be opened wider. */
  wrap?: boolean
}) {
  const rows = createMemo(() =>
    findings(props.items).filter(
      (row) => !props.troubles || row.state !== 'ok',
    ),
  )
  return (
    <Show when={rows().length > 0}>
      <Section title={props.title}>
        <For each={rows()} keyed={(row) => row.key}>
          {(row) => (
            <Row
              wrap={props.wrap}
              state={row().state}
              title={row().title}
              meta={row().meta}
              href={row().href}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
