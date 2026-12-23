// A person where they are a fact: their name, leading to their page.
import { Show } from 'solid-js'
import { usePeople } from '../data/people'

export function Person(props: { email: string }) {
  const people = usePeople()
  return (
    <Show when={people.page(props.email)} fallback={people.named(props.email)}>
      {(page) => <a href={page()}>{people.named(props.email)}</a>}
    </Show>
  )
}
