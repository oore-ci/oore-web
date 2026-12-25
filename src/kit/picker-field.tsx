// Kit: the select and checks kinds of Field where there are many choices. A
// box to type in that narrows them; several chosen ones stand over it. Loaded
// on screens that offer more than a dozen.
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from '@ui-sdk/solid/combobox'
import { createMemo, For, Show } from 'solid-js'
import { Chevron } from './chevron'
import { Cover } from './cover'
import type { ChecksField, Option, SelectField } from './field'
import { useTyped } from './sheet-form'
import { Icon } from './icon'
import { Drawing } from './drawing'

const TICK = 'M5 12.5l4.5 4.5L19 7'

function Face(props: { option: Option }) {
  return (
    <>
      <Show when={props.option.app}>
        <Cover app={{ id: props.option.id, name: props.option.title }} />
      </Show>
      <span>{props.option.title}</span>
    </>
  )
}

function Choices(props: { options: ReadonlyArray<Option> }) {
  return (
    <ComboboxContent sideOffset={4}>
      <ComboboxEmpty>Nothing matches</ComboboxEmpty>
      <ComboboxList>
        <For each={props.options} keyed={(option) => option.id}>
          {(option) => (
            <ComboboxItem value={option().id} label={option().title}>
              <Face option={option()} />
              <ComboboxItemIndicator>
                <Drawing d={TICK} />
              </ComboboxItemIndicator>
            </ComboboxItem>
          )}
        </For>
      </ComboboxList>
    </ComboboxContent>
  )
}

function Box(props: { label: string; placeholder?: string }) {
  return (
    <div class="pick-in">
      <ComboboxInput class="in w" placeholder={props.placeholder} />
      <ComboboxTrigger aria-label={`Show ${props.label}`}>
        <Chevron />
      </ComboboxTrigger>
    </div>
  )
}

const useTitles = (options: () => ReadonlyArray<Option>) => {
  const known = createMemo(
    () => new Map(options().map((option) => [option.id, option])),
  )
  return {
    of: (id: string): Option => known().get(id) ?? { id, title: id },
    title: (id: string) => known().get(id)?.title ?? '',
  }
}

function One(props: { field: SelectField }) {
  const titles = useTitles(() => props.field.options)
  return (
    <Combobox
      value={props.field.value}
      itemToLabel={titles.title}
      autoHighlight="always"
      onValueChange={(next) => {
        // An emptied box is not a choice: it goes back to what was chosen.
        if (next !== null) props.field.onChange(next)
      }}
    >
      <Box label={props.field.label} />
      <Choices options={props.field.options} />
    </Combobox>
  )
}

function Several(props: { field: ChecksField }) {
  const typed = useTyped()
  const titles = useTitles(() => props.field.options)
  return (
    <Combobox
      multiple
      value={props.field.value}
      itemToLabel={titles.title}
      autoHighlight="always"
      onValueChange={(next) => {
        typed(props.field.value, next)
        props.field.onChange(next)
      }}
    >
      <ComboboxChips class="picks">
        <Show when={props.field.value.length > 0}>
          <div>
            <For each={props.field.value} keyed={(id) => id}>
              {(id) => (
                <ComboboxChip class="chip" value={id()}>
                  <Face option={titles.of(id())} />
                  <ComboboxChipRemove
                    aria-label={`Remove ${titles.title(id())}`}
                  >
                    <Icon name="close" />
                  </ComboboxChipRemove>
                </ComboboxChip>
              )}
            </For>
          </div>
        </Show>
        <Box label={props.field.label} placeholder="Type to find" />
      </ComboboxChips>
      <Choices options={props.field.options} />
    </Combobox>
  )
}

export default function PickerBox(props: { field: SelectField | ChecksField }) {
  return (
    <Show
      when={props.field.kind === 'checks' ? props.field : undefined}
      fallback={
        <Show when={props.field.kind === 'select' ? props.field : undefined}>
          {(field) => <One field={field()} />}
        </Show>
      }
    >
      {(field) => <Several field={field()} />}
    </Show>
  )
}
