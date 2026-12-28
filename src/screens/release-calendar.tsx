// The release calendar on Releases: a month of submissions, releases and rollout
// steps across every app the person can see.
import { createMemo, createSignal, Show } from 'solid-js'
import { answer, unanswered } from '../data/answer'
import { monthDays, monthName, WEEKDAYS } from '../data/release-calendar'
import { useReleaseCalendar } from '../data/use-release-calendar'
import { nowSeconds } from '../data/time'
import { Calendar, Section } from '../kit'
import { Unread } from './empty-states'

export default function ReleaseCalendar() {
  const [offset, setOffset] = createSignal(0)
  const asked = useReleaseCalendar(nowSeconds, offset)
  const entries = createMemo(() => answer(asked)?.entries ?? [])
  // It is there once something has a date, and stays while months are turned.
  const shown = createMemo<boolean>((was) => was || entries().length > 0)
  const turn = (by: number) => setOffset((now) => now + by)
  return (
    <Show when={shown()}>
      <Section title="Calendar">
        <Show when={unanswered(asked)}>
          <Unread
            title="This month did not load"
            onRetry={() => void asked.refetch()}
          />
        </Show>
        <Calendar
          title={monthName(nowSeconds(), offset())}
          weekdays={WEEKDAYS}
          days={monthDays(nowSeconds(), offset(), entries())}
          none="No release dates this month"
          onBack={() => turn(-1)}
          onNext={() => turn(1)}
          onToday={offset() === 0 ? undefined : () => setOffset(0)}
        />
      </Section>
    </Show>
  )
}
