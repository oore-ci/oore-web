// Kit: Calendar. One month, Monday first, with what falls on each day. Where
// there is no room for seven columns it is a list of the days that have
// something, in the same elements.
import { For, Show } from 'solid-js'
import { Button } from './button'
import { Icon } from './icon'
import { State, type StateName } from './state'

export interface CalendarMark {
  id: string
  is: StateName
  /** What it is about: "Flutter Shop 2.5.1". */
  title: string
  /** What happens, and when: "Submits for review 09:00". */
  note: string
  href: string
}

export interface CalendarDay {
  /** Its number in the month. */
  number: number
  /** The day in words: "Mon 21 Dec". */
  name: string
  today: boolean
  /** It belongs to the month before or after. */
  outside: boolean
  marks: ReadonlyArray<CalendarMark>
}

export function Calendar(props: {
  /** The month: "December 2026". */
  title: string
  /** The names over the columns. */
  weekdays: ReadonlyArray<string>
  days: ReadonlyArray<CalendarDay>
  /** What it says in place of a list when no day has anything. */
  none: string
  onBack: () => void
  onNext: () => void
  /** Back to this month; absent while it is shown. */
  onToday?: () => void
}) {
  return (
    <div class="cal" role="group" aria-label={props.title}>
      <div class="cal-head">
        <h3 aria-live="polite">{props.title}</h3>
        <Show when={props.onToday}>
          {(today) => (
            <Button quiet onClick={today()}>
              This month
            </Button>
          )}
        </Show>
        <Button quiet label="Month before" onClick={props.onBack}>
          <span class="cal-back">
            <Icon name="right" />
          </span>
        </Button>
        <Button quiet label="Month after" onClick={props.onNext}>
          <Icon name="right" />
        </Button>
      </div>
      <div class="cal-names" aria-hidden="true">
        <For each={props.weekdays}>{(name) => <span>{name}</span>}</For>
      </div>
      <ol>
        <For each={props.days} keyed={(day) => day.name}>
          {(day) => (
            <li
              class={{
                out: day().outside,
                now: day().today,
                bare: day().marks.length === 0,
              }}
              aria-current={day().today ? 'date' : undefined}
            >
              <span class="cal-day">
                <span aria-hidden="true">{day().number}</span>
                <span class="cal-name">{day().name}</span>
              </span>
              <For each={day().marks} keyed={(mark) => mark.id}>
                {(mark) => (
                  <a
                    href={mark().href}
                    title={`${mark().title}: ${mark().note}`}
                  >
                    <State is={mark().is} />
                    <span class="cal-words">
                      <span>{mark().title}</span>
                      <span class="cal-note">{mark().note}</span>
                    </span>
                  </a>
                )}
              </For>
            </li>
          )}
        </For>
      </ol>
      <Show when={props.days.every((day) => day.marks.length === 0)}>
        <p>{props.none}</p>
      </Show>
    </div>
  )
}
