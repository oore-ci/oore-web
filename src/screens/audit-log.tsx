// The audit log: who did what, by day, newest first.
import type { AuditLogCategory, AuditLogEntry } from '@oore/client/models'
import {
  getAuditLogActivityOptions,
  listAuditLogsOptions,
  listUsersOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQueries, useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  activityLine,
  auditDayLabel,
  auditDayLine,
  auditMarks,
  auditTime,
  describeAuditEntry,
  groupAuditEntries,
  type AuditRow,
} from '../data/audit-log'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { userName } from '../data/users'
import {
  Chip,
  Empty,
  Group,
  Page,
  Row,
  Section,
  Sentence,
  Strip,
  Tabs,
  Turn,
  type Mark,
} from '../kit'
import { usePagedList, useTabParam } from './screen-helpers'
import { ShowMoreRow } from './show-more'

const PAGE = 100
const DAYS = 30
const MOST_PEOPLE = 100
const ANYONE = 'anyone'
const OORE = 'system'

function Entry(props: { row: AuditRow }) {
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
      tag={auditTime(entry().created_at)}
      by={said().actor}
      title={<Sentence parts={said().say} />}
      meta={said().meta ?? undefined}
      href={href()}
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

function AuditList(props: {
  category?: AuditLogCategory
  actor?: string
  marks: Array<Mark>
}) {
  const { pages, more } = usePagedList()
  const asked = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) =>
      scoped(
        listAuditLogsOptions({
          client: client(),
          query: {
            category: props.category,
            actor_id: props.actor,
            limit: PAGE,
            offset: page * PAGE,
          },
        }),
      ),
    ),
  }))
  // The first page is waited for; later ones join the list as they land.
  const entries = createMemo(() =>
    asked.flatMap((page, index): Array<AuditLogEntry> => {
      if (index === 0) return page.data?.entries ?? []
      return page.isSuccess ? page.data.entries : []
    }),
  )
  const total = () => asked[0]?.data?.total ?? 0
  const loadingMore = () =>
    asked.some((page, index) => index > 0 && page.isPending)
  const days = createMemo(() => groupAuditEntries(entries()))

  return (
    <Section>
      <Show
        when={entries().length > 0}
        fallback={
          <Empty
            title={
              props.category || props.actor
                ? 'Nothing like that recorded'
                : 'Nothing recorded yet'
            }
          />
        }
      >
        <For each={days()} keyed={(day) => day.date}>
          {(day, index) => (
            <Group
              title={auditDayLabel(day().date)}
              meta={auditDayLine(day())}
              drawing={
                <Show when={index() === 0 && props.marks.length > 0}>
                  <Strip label={`Last ${DAYS} days`} marks={props.marks} />
                </Show>
              }
            >
              <For each={day().rows} keyed={(row) => String(row.entry.id)}>
                {(row) => <Entry row={row()} />}
              </For>
            </Group>
          )}
        </For>
        <ShowMoreRow
          shown={entries().length}
          total={total()}
          pending={loadingMore()}
          onMore={more}
        />
      </Show>
    </Section>
  )
}

const KINDS = ['all', 'builds', 'settings', 'access'] as const

export default function AuditLog() {
  const [kind, setKind] = useTabParam(KINDS, 'all', 'kind')
  const [search, setSearch] = useSearchParams<{ by?: string }>()
  const actor = () => search.by || undefined
  const people = useQuery(() =>
    optional(
      listUsersOptions({ client: client(), query: { limit: MOST_PEOPLE } }),
    ),
  )
  const anyone = createMemo(() => [
    { id: ANYONE, title: 'Anyone' },
    ...(answer(people)?.users ?? []).map((user) => ({
      id: user.id,
      title: userName(user),
    })),
    { id: OORE, title: 'Oore' },
  ])
  const activity = useQuery(() =>
    optional(
      getAuditLogActivityOptions({
        client: client(),
        query: {
          days: DAYS,
          utc_offset_minutes: -new Date().getTimezoneOffset(),
        },
      }),
    ),
  )
  // The count and the strip are of everything, so they stay out of a part.
  const whole = () => kind() === 'all' && !actor()
  const marks = createMemo(() =>
    whole() ? auditMarks(answer(activity)?.days ?? []) : [],
  )
  const list = (category?: AuditLogCategory) => () => (
    <AuditList category={category} actor={actor()} marks={marks()} />
  )
  return (
    <Page
      title="Audit log"
      meta={whole() ? activityLine(answer(activity), DAYS) : undefined}
      picks={[
        {
          label: 'Person',
          value: actor() ?? ANYONE,
          options: anyone(),
          onChange: (id) => setSearch({ by: id === ANYONE ? undefined : id }),
        },
      ]}
    >
      <Tabs
        label="Which events"
        value={kind()}
        onChange={setKind}
        tabs={[
          { id: 'all', title: 'All', body: list() },
          { id: 'builds', title: 'Builds', body: list('builds') },
          { id: 'settings', title: 'Settings', body: list('settings') },
          { id: 'access', title: 'Access', body: list('access') },
        ]}
      />
    </Page>
  )
}
