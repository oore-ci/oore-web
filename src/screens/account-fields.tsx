// The fields a new store account is typed in, wherever one is added.
import { Show } from 'solid-js'
import { WHO } from '../data/credentials'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { Field } from '../kit'

interface Typed {
  who: string
  keyId: string
  issuerId: string
  files: Array<File>
}

/** Only an admin can give the whole organization one. */
export function WhoField(props: {
  value: string | undefined
  onChange: (value: string) => void
}) {
  return (
    <Show when={seesEveryApp(session().role)}>
      <Field
        kind="select"
        label="Who can use it"
        value={props.value ?? 'app'}
        options={WHO}
        onChange={(value) => props.onChange(value)}
      />
    </Show>
  )
}

export function AccountFields(props: {
  apple: boolean
  typed: Typed | undefined
  wrong: (key: 'keyId' | 'issuerId' | 'files') => string | undefined
  onType: (part: Partial<Omit<Typed, 'who'>>) => void
}) {
  return (
    <>
      <Show when={props.apple}>
        <Field
          kind="code"
          label="Key ID"
          value={props.typed?.keyId ?? ''}
          error={props.wrong('keyId')}
          onChange={(keyId) => props.onType({ keyId })}
        />
        <Field
          kind="code"
          label="Issuer ID"
          value={props.typed?.issuerId ?? ''}
          error={props.wrong('issuerId')}
          onChange={(issuerId) => props.onType({ issuerId })}
        />
      </Show>
      <Field
        kind="file"
        label={props.apple ? 'Private key .p8' : 'Service account .json'}
        accept={props.apple ? '.p8' : '.json'}
        value={props.typed?.files ?? []}
        error={props.wrong('files')}
        onChange={(files) => props.onType({ files })}
      />
    </>
  )
}
