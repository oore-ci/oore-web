// Add a certificate or keystore to an app's signing library, or replace
// the files of one that is there.
import type {
  Project,
  SigningIdentity,
  SigningIdentityKind,
} from '@oore/client/models'
import { createEffect, createSignal, Show } from 'solid-js'
import {
  nameOfFile,
  SIGNING_KINDS,
  stillNeeds,
  type IdentityUpload,
  type UploadField,
} from '../data/signing'
import { useSigningActions } from '../data/signing-actions'
import { refusal } from '../data/refusal'
import { Field, Sheet, useOverlays } from '../kit'

export function SigningSheet(props: {
  open: boolean
  project: Project
  /** The identity whose files are being replaced. Absent when adding. */
  replaces: SigningIdentity | undefined
  /** The one kind that is of use, where a pipeline asks for it. */
  only?: SigningIdentityKind
  /** Told what was saved, before the sheet closes. */
  onSaved?: (identity: SigningIdentity) => Promise<void>
  onClose: () => void
}) {
  const overlays = useOverlays()
  const actions = useSigningActions(() => props.project.id)
  createEffect(
    () => props.open,
    (open) => {
      if (open) actions.save.reset()
    },
  )
  const [pickedKind, setPickedKind] =
    createSignal<SigningIdentityKind>('ios_distribution')
  const [typedName, setTypedName] = createSignal<string>()
  const [file, setFile] = createSignal<File>()
  const [password, setPassword] = createSignal('')
  const [profiles, setProfiles] = createSignal<Array<File>>([])
  const [keyAlias, setKeyAlias] = createSignal('')
  const [keyPassword, setKeyPassword] = createSignal('')

  const picked = () => {
    const one = file()
    return one ? [one] : []
  }
  const kind = () => props.replaces?.kind ?? props.only ?? pickedKind()
  // It is called what its file is called, until someone types a name.
  const name = () => typedName() ?? props.replaces?.name ?? nameOfFile(file())
  const upload = (): IdentityUpload => ({
    kind: kind(),
    name: name(),
    file: file(),
    password: password(),
    profiles: profiles(),
    keyAlias: keyAlias() || (props.replaces?.key_alias ?? ''),
    keyPassword: keyPassword(),
  })
  const [missing, setMissing] = createSignal(false)
  const wrong = (field: UploadField) => {
    const needs = missing() ? stillNeeds(upload()) : undefined
    return needs?.[0] === field ? needs[1] : undefined
  }
  const close = () => {
    setMissing(false)
    setTypedName(undefined)
    setFile(undefined)
    setPassword('')
    setProfiles([])
    setKeyAlias('')
    setKeyPassword('')
    props.onClose()
  }
  const save = async () => {
    if (stillNeeds(upload())) {
      setMissing(true)
      return
    }
    try {
      const called = name().trim()
      const { identity } = await actions.save.mutate({
        upload: upload(),
        replaces: props.replaces?.id,
      })
      await props.onSaved?.(identity)
      overlays.notify(`${called} ${props.replaces ? 'replaced' : 'added'}`)
      close()
    } catch {
      // The sheet stays open and says so.
    }
  }

  const named = () => (
    <Field
      kind="text"
      label="Name"
      value={name()}
      error={wrong('name')}
      onChange={setTypedName}
    />
  )
  return (
    <Sheet
      open={props.open}
      title={props.replaces ? `Replace ${props.replaces.name}` : 'Add signing'}
      verb="Save"
      pending={actions.save.isPending}
      error={
        actions.save.isError
          ? refusal(actions.save.error, 'Could not save the files')
          : undefined
      }
      onClose={close}
      onDone={() => void save()}
    >
      <Show when={!props.replaces && !props.only}>
        <Field
          kind="select"
          label="Kind"
          value={kind()}
          options={SIGNING_KINDS}
          onChange={(next) =>
            setPickedKind(
              SIGNING_KINDS.find((each) => each.id === next)?.id ?? kind(),
            )
          }
        />
      </Show>
      <Show
        when={kind() === 'ios_distribution'}
        fallback={
          <>
            <Field
              kind="file"
              label="Keystore"
              accept=".jks,.keystore"
              value={picked()}
              error={wrong('file')}
              onChange={(files) => setFile(files[0])}
            />
            {named()}
            <Field
              kind="secret"
              label="Keystore password"
              value={password()}
              onChange={setPassword}
            />
            <Field
              kind="code"
              label="Key alias"
              value={upload().keyAlias}
              placeholder="upload"
              error={wrong('keyAlias')}
              onChange={setKeyAlias}
            />
            <Field
              kind="secret"
              label="Key password (optional)"
              value={keyPassword()}
              onChange={setKeyPassword}
            />
          </>
        }
      >
        <Field
          kind="file"
          label="Certificate"
          accept=".p12"
          value={picked()}
          error={wrong('file')}
          onChange={(files) => setFile(files[0])}
        />
        <Field
          kind="file"
          label="Profiles"
          accept=".mobileprovision"
          many
          value={profiles()}
          error={wrong('profiles')}
          onChange={setProfiles}
        />
        {named()}
        <Field
          kind="secret"
          label="Certificate password"
          value={password()}
          onChange={setPassword}
        />
      </Show>
    </Sheet>
  )
}
