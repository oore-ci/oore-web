// A code a phone opens from this screen, or why there is none.
import { Show } from 'solid-js'
import { links } from '../data/links'
import { NO_PHONES, phonesOpen } from '../data/phone-code'
import { session } from '../data/session'
import { Button, Qr, Row } from '../kit'

export function PhoneCode(props: {
  /** The address the code holds, unchanged. */
  value: string
  label: string
  /** Stands before the code, where the code is one row of several. */
  title?: string
}) {
  const code = () => <Qr value={props.value} label={props.label} />
  return (
    <Show
      when={phonesOpen(props.value, location.hostname)}
      fallback={
        <Row title={NO_PHONES}>
          <Show when={session().role === 'owner'}>
            <Button href={links.general()}>Set an address</Button>
          </Show>
        </Row>
      }
    >
      <Show when={props.title} fallback={<Row title={code()} />}>
        <Row title={props.title}>{code()}</Row>
      </Show>
    </Show>
  )
}
