// The fields a new store account is typed in, wherever one is added.
import { createSignal, Show } from 'solid-js'
import { WHO } from '../data/credentials'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import {
  APPLE_KEYS,
  APPLE_RIGHTS,
  CLOUD_SHELL,
  emailOf,
  GOOGLE_KEY,
  keyIdOf,
  PLAY_RIGHTS,
  PLAY_USERS,
} from '../data/store-help'
import { Callout, Field } from '../kit'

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
        label="Available to"
        value={props.value ?? 'app'}
        options={WHO}
        onChange={(value) => props.onChange(value)}
      />
    </Show>
  )
}

const away = (url: string) => () => void window.open(url, '_blank', 'noopener')

/** The way to a new key: Apple's page, or a command that makes Google's. */
function Source(props: { apple: boolean }) {
  return (
    <Show
      when={props.apple}
      fallback={
        <Callout
          is="none"
          title="Create the key in Google Cloud Shell"
          code={GOOGLE_KEY}
          codeLabel="Command"
          lang="sh"
          acts={[
            { verb: 'Open Cloud Shell', icon: 'out', onAct: away(CLOUD_SHELL) },
          ]}
        />
      }
    >
      <Callout
        is="none"
        title="Create a team key"
        acts={[
          {
            verb: 'Open App Store Connect',
            icon: 'out',
            onAct: away(APPLE_KEYS),
          },
        ]}
      >
        {APPLE_RIGHTS}
      </Callout>
    </Show>
  )
}

export function AccountFields(props: {
  apple: boolean
  /** It publishes to Google Play, which has to know the account too. */
  play?: boolean
  typed: Typed | undefined
  wrong: (key: 'keyId' | 'issuerId' | 'files') => string | undefined
  onType: (part: Partial<Omit<Typed, 'who'>>) => void
}) {
  const [email, setEmail] = createSignal<string>()
  const pick = (files: Array<File>) => {
    const file = files.at(0)
    const keyId = props.apple && file ? keyIdOf(file.name) : undefined
    props.onType(keyId && !props.typed?.keyId ? { files, keyId } : { files })
    setEmail(undefined)
    if (props.play) void file?.text().then((json) => setEmail(emailOf(json)))
  }
  return (
    <>
      <Source apple={props.apple} />
      <Field
        kind="file"
        label={props.apple ? 'Private key .p8' : 'Service account .json'}
        accept={props.apple ? '.p8' : '.json'}
        value={props.typed?.files ?? []}
        error={props.wrong('files')}
        onChange={pick}
      />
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
      <Show when={props.play ? email() : undefined}>
        {(account) => (
          <Callout
            is="none"
            title="Invite this account in Play Console"
            code={account()}
            codeLabel="Email"
            acts={[
              {
                verb: 'Open Play Console',
                icon: 'out',
                onAct: away(PLAY_USERS),
              },
            ]}
          >
            {PLAY_RIGHTS}
          </Callout>
        )}
      </Show>
    </>
  )
}
