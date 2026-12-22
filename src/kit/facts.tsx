// The short facts beside a title: "2 building", "3 of 5 runners online". The
// number each starts with is the part that is read, so it is the part in ink.
import { For, Show } from 'solid-js'

const COUNT =
  /^(?:#?\d[\w.,%]*(?: \d+s)?(?: of \d+)?|(?:usually|step|last passed) \S+(?: \d+s)?(?: of \d+)?)(?= |,|$)/

export function Facts(props: { of: ReadonlyArray<string> | undefined }) {
  return (
    <Show when={props.of?.length}>
      <p class="facts">
        <For each={props.of} keyed={false}>
          {(fact) => {
            const count = () => COUNT.exec(fact())?.[0] ?? ''
            return (
              <span>
                <Show when={count()}>
                  <b>{count()}</b>
                </Show>
                {fact().slice(count().length)}
              </span>
            )
          }}
        </For>
      </p>
    </Show>
  )
}
