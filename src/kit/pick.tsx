// Kit: Pick. A choice that stands in the head of a page, such as the period
// Insights covers or the app a list is narrowed to. The UI SDK's Select, as
// a button that shows what is chosen.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/solid/select'
import { createMemo, For } from 'solid-js'
import type { Option } from './field'
import { Icon } from './icon'

export default function Pick(props: {
  label: string
  value: string
  options: ReadonlyArray<Option>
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
        if (next !== null) props.onChange(String(next))
      }}
    >
      <SelectTrigger class="btn pick" aria-label={props.label}>
        <SelectValue />
        <Icon name="down" />
      </SelectTrigger>
      <SelectContent sideOffset={6}>
        <For each={props.options} keyed={(option) => option.id}>
          {(option) => (
            <SelectItem value={option().id}>{option().title}</SelectItem>
          )}
        </For>
      </SelectContent>
    </Select>
  )
}
