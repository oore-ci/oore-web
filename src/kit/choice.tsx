// The UI SDK's Select, which `pick` and `select-field` dress.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/solid/select'
import type { JSX } from '@solidjs/web'
import { createMemo, For } from 'solid-js'
import type { Option } from './field'

export function Choice(props: {
  class: string
  /** Its name, where no label stands beside it. */
  label?: string
  value: string
  options: ReadonlyArray<Option>
  offset: number
  /** What stands behind the chosen title. */
  children: JSX.Element
  onChange: (id: string) => void
}) {
  const items = createMemo(() =>
    props.options.map((option) => ({ value: option.id, label: option.title })),
  )
  return (
    <Select
      items={items()}
      value={props.value}
      onValueChange={(next) => {
        // An option's id may be '', which stands for "none".
        if (next !== null) props.onChange(String(next))
      }}
    >
      <SelectTrigger class={props.class} aria-label={props.label}>
        <SelectValue />
        {props.children}
      </SelectTrigger>
      <SelectContent sideOffset={props.offset}>
        <For each={props.options} keyed={(option) => option.id}>
          {(option) => (
            <SelectItem value={option().id}>{option().title}</SelectItem>
          )}
        </For>
      </SelectContent>
    </Select>
  )
}
