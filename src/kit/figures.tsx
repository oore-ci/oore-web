// Kit: Figures. A few numbers beside each other over the one Graph they
// share: the number that is pressed is the one drawn.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { For, Show } from 'solid-js'

export interface Figure {
  id: string
  title: string
  value: string
  /** How it compares, or whose it is: "Android · was 0.52%". */
  note?: string
  /** It is past what it may be. */
  over?: boolean
}

export function Figures(props: {
  label: string
  value: string
  of: ReadonlyArray<Figure>
  onChange: (id: string) => void
}) {
  return (
    <ToggleGroup
      class="figures"
      aria-label={props.label}
      value={[props.value]}
      onValueChange={(next) => {
        const id = next.find((each) => each !== props.value)
        if (id !== undefined) props.onChange(String(id))
      }}
    >
      <For each={props.of} keyed={(figure) => figure.id}>
        {(figure) => (
          <Toggle class="figure" value={figure().id}>
            <span class="m">{figure().title}</span>
            <b class={{ bad: figure().over }}>{figure().value}</b>
            <Show when={figure().note}>
              <small class="m">{figure().note}</small>
            </Show>
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  )
}
