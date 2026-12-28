// What testers wrote lately, about one app or every app.
import type { RecentFeedback } from '@oore/client/models'
import { listRecentFeedbackOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { unanswered, answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { noteAbout } from '../data/sharing'
import { since } from '../data/time'
import { joinMeta } from '../data/words'
import { Empty, Row, Section } from '../kit'
import { Unread } from './empty-states'

/** The most the daemon looks back. */
const DAYS = 30

export function LatestNotes(props: { projectId?: string }) {
  const listed = useQuery(() =>
    optional(
      listRecentFeedbackOptions({ client: client(), query: { days: DAYS } }),
    ),
  )
  const notes = createMemo((): Array<RecentFeedback> =>
    (answer(listed)?.feedback ?? []).filter(
      (note) => !props.projectId || note.project_id === props.projectId,
    ),
  )
  return (
    <Section title="Tester notes" count={notes().length || undefined}>
      <Show when={unanswered(listed)}>
        <Unread
          title="The notes did not load"
          onRetry={() => void listed.refetch()}
        />
      </Show>
      <Show when={answer(listed) && notes().length === 0}>
        <Empty title="No notes in the last 30 days" />
      </Show>
      <For each={notes()} keyed={(note) => note.feedback.id}>
        {(note) => {
          const from = () =>
            note().feedback.author_name ?? note().feedback.author_email
          return (
            <Row
              wrap
              face={from()}
              title={note().feedback.message}
              meta={joinMeta(
                props.projectId ? undefined : note().project_name,
                `#${note().build_number}`,
                from(),
                noteAbout(note().feedback),
              )}
              href={links.build(note().feedback.build_id)}
              when={since(note().feedback.created_at)}
            />
          )
        }}
      </For>
    </Section>
  )
}
