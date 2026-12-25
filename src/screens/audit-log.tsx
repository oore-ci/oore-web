// The audit log: who did what, by day, newest first.
import type { AuditLogCategory, AuditLogEntry } from '@oore/client/models'
import {
  getAuditLogActivityOptions,
  listAuditLogsOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  activityLine,
  auditDayLabel,
  auditDayLine,
  auditMarks,
  AUDIT_PERIODS,
  auditSince,
  groupAuditEntries,
} from '../data/audit-log'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { clockTime } from '../data/time'
import { useEveryUser } from '../data/use-every-user'
import { userName } from '../data/users'
import {
  Empty,
  Group,
  Page,
  Search,
  Section,
  Strip,
  Tabs,
  type Mark,
} from '../kit'
import { AuditEntry } from './audit-entry'
import { usePagedList, useTabParam, useWords } from './screen-helpers'
import { ShowMoreRow } from './show-more'

const PAGE = 100
const DAYS = 30
const ANYONE = 'anyone'
const OORE = 'system'

function AuditList(props: {
  category?: AuditLogCategory
  actor?: string
  /** Only what happened since, in seconds. */
  since?: number
  words: string
  onWords: (words: string) => void
  marks: Array<Mark>
}) {
  const looked = useWords(
    () => props.words,
    (words) => props.onWords(words),
  )
  const query = createMemo(() => ({
    category: props.category,
    actor_id: props.actor,
    from_ts: props.since,
    q: looked.words() || undefined,
  }))
  // Another question starts at its first page again.
  const { pages, more } = usePagedList(() => JSON.stringify(query()))
  const asked = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) => ({
      ...scoped(
        listAuditLogsOptions({
          client: client(),
          query: { ...query(), limit: PAGE, offset: page * PAGE },
        }),
      ),
      // The rows stay while others are looked for.
      placeholderData: keepPreviousData,
    })),
  }))
  // The first page is waited for; later ones join the list as they land.
  const entries = createMemo(() =>
    asked.flatMap((page, index): Array<AuditLogEntry> => {
      if (index === 0) return page.data?.entries ?? []
      return page.isSuccess && !page.isPlaceholderData ? page.data.entries : []
    }),
  )
  /** The next page, or first the ones that did not come. */
  const showMore = () => {
    const missing = asked.filter((page) => page.isError)
    if (missing.length === 0) more()
    for (const page of missing) void page.refetch()
  }
  const total = () => asked[0]?.data?.total ?? 0
  const loadingMore = () =>
    asked.some(
      (page, index) =>
        index > 0 &&
        (page.isPending ||
          page.isPlaceholderData ||
          (page.isError && page.isFetching)),
    )
  const days = createMemo(() => groupAuditEntries(entries()))

  const narrowed = () =>
    [props.category, props.actor, props.since, looked.words()].some(Boolean)

  return (
    <>
      <Search
        label="Search the audit log"
        value={looked.typed()}
        onChange={looked.type}
      />
      <Section>
        <Show
          when={entries().length > 0}
          fallback={
            <Empty
              title={narrowed() ? 'Nothing matches' : 'Nothing recorded yet'}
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
                  {(row) => (
                    <AuditEntry
                      row={row()}
                      tag={clockTime(row().entry.created_at)}
                    />
                  )}
                </For>
              </Group>
            )}
          </For>
          <ShowMoreRow
            shown={entries().length}
            total={total()}
            pending={loadingMore()}
            failed={asked.some((page) => page.isError)}
            onMore={showMore}
          />
        </Show>
      </Section>
    </>
  )
}

const KINDS = ['all', 'builds', 'settings', 'access'] as const

export default function AuditLog() {
  const [kind, setKind] = useTabParam(KINDS, 'all', 'kind')
  const [search, setSearch] = useSearchParams<{
    by?: string
    since?: string
    q?: string
  }>()
  const actor = () => search.by || undefined
  const words = () => search.q ?? ''
  const since = createMemo(() => auditSince(search.since))
  const people = useEveryUser()
  const anyone = createMemo(() => [
    { id: ANYONE, title: 'Anyone' },
    ...((people.isSuccess ? answer(people) : undefined)?.users ?? []).map(
      (user) => ({
        id: user.id,
        title: userName(user),
      }),
    ),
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
  const whole = () => kind() === 'all' && !actor() && !since() && !words()
  const marks = createMemo(() =>
    whole() ? auditMarks(answer(activity)?.days ?? []) : [],
  )
  const list = (category?: AuditLogCategory) => () => (
    <AuditList
      category={category}
      actor={actor()}
      since={since()}
      words={words()}
      onWords={(q) => setSearch({ q: q || undefined }, { replace: true })}
      marks={marks()}
    />
  )
  return (
    <Page
      title="Audit log"
      meta={whole() ? activityLine(answer(activity), DAYS) : undefined}
      picks={[
        {
          label: 'Period',
          value: since() ? (search.since ?? 'all') : 'all',
          options: AUDIT_PERIODS,
          onChange: (id) => setSearch({ since: id === 'all' ? undefined : id }),
        },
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
