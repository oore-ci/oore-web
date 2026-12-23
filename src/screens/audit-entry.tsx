// One thing somebody did, as a sentence. The audit log and a person's page
// both say it this way.
import { createMemo, Show } from 'solid-js'
import { describeAuditEntry, type AuditRow } from '../data/audit-log'
import { links } from '../data/links'
import { Chip, Row, Sentence, Turn } from '../kit'

export function AuditEntry(props: {
  row: AuditRow
  tag?: string
  when?: string
}) {
  const entry = () => props.row.entry
  const said = createMemo(() => describeAuditEntry(entry()))
  const href = createMemo(() => {
    const id = entry().build_id
    return id ? links.build(id) : undefined
  })
  const chip = () =>
    props.row.repeats.length > 0
      ? `${props.row.repeats.length + 1} times`
      : said().problem
        ? undefined
        : (entry().token_name ?? undefined)
  return (
    <Row
      tag={props.tag}
      by={said().actor}
      title={<Sentence parts={said().say} />}
      meta={said().meta ?? undefined}
      href={href()}
      when={props.when}
    >
      <Show when={said().turn}>
        {(turn) => <Turn from={turn().from} to={turn().to} />}
      </Show>
      <Show when={chip()}>{(text) => <Chip>{text()}</Chip>}</Show>
      <Show when={said().problem}>
        {(problem) => <Chip bad>{problem()}</Chip>}
      </Show>
    </Row>
  )
}
