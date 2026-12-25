// Change one stored key: its name, its file or value, one profile of many,
// and who can use it. What is left alone stays as it is stored.
import type { Credential, SigningIdentity } from '@oore/client/models'
import { listSigningIdentitiesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, Show, untrack } from 'solid-js'
import { answer } from '../data/answer'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { useCredentialActions } from '../data/credential-actions'
import {
  canMove,
  editError,
  editOf,
  kept,
  type CredentialEdit,
} from '../data/credential-edit'
import {
  changeWarning,
  EVERYONE,
  isAppleKey,
  isGoogle,
  isLeftBehind,
  isSecret,
  isSigning,
} from '../data/credentials'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { useAppList } from '../data/use-every-app'
import { Field, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

/** What the signing library knows of it: the profiles, by bundle ID. */
export function useIdentity(
  credential: () => Credential,
  wanted: () => boolean = () => true,
): () => SigningIdentity | undefined {
  const asked = () =>
    isSigning(credential()) && !isLeftBehind(credential()) && wanted()
  const library = useQuery(() =>
    when(
      optional(
        listSigningIdentitiesOptions({
          client: client(),
          path: { project_id: credential().project_id ?? '' },
        }),
      ),
      asked(),
    ),
  )
  return () =>
    answer(library, asked())?.identities.find(
      (each) => each.id === credential().id,
    )
}

export function CredentialSheet(props: {
  open: boolean
  credential: Credential
  onClose: () => void
}) {
  const overlays = useOverlays()
  const { change } = useCredentialActions()
  const key = () => props.credential
  const sheet = useSheetDraft<CredentialEdit>(change)
  const edit = sheet.draft
  const identity = useIdentity(key, () => props.open)
  const stored = createMemo(() =>
    (identity()?.profiles ?? []).map((each) => each.bundle_id),
  )
  // Only opening it starts over: what is typed outlives a refresh of the list.
  createEffect(
    () => props.open,
    (open) => {
      if (open) sheet.open(untrack(() => editOf(key())))
    },
  )
  const apps = useAppList()
  const whoOptions = createMemo(() => {
    const own = key().project_id
    const listed = apps().map((app) => ({ id: app.id, title: app.name }))
    return [
      { id: EVERYONE, title: 'Every app' },
      ...(own && !listed.some((app) => app.id === own)
        ? [{ id: own, title: key().project_name ?? own }]
        : []),
      ...listed,
    ]
  })
  const close = () => {
    sheet.close()
    props.onClose()
  }
  const save = async () => {
    const now = edit()
    if (!now || sheet.stopped(editError(key(), now, stored()))) return
    const warning = changeWarning(key(), now.name.trim(), now.who)
    if (warning && !(await overlays.confirm(warning))) return
    const sent = await sheet.submit(
      () => change.mutate({ credential: key(), edit: now, stored: stored() }),
      () => overlays.notify(`${now.name.trim()} saved`),
    )
    if (sent) props.onClose()
  }
  const android = () => key().kind === 'android_keystore'
  const ios = () => key().kind === 'ios_distribution'
  const fileLabel = () => {
    if (isAppleKey(key())) return 'New private key .p8'
    if (isGoogle(key())) return 'New service account .json'
    return android() ? 'New keystore' : 'New certificate'
  }
  const accept = () => {
    if (isAppleKey(key())) return '.p8'
    if (isGoogle(key())) return '.json'
    return android() ? '.jks,.keystore' : '.p12'
  }

  return (
    <Sheet
      open={sheet.isOpen()}
      title={`Edit ${key().name}`}
      verb="Save"
      pending={change.isPending || (ios() && !identity())}
      error={sheet.error(change, 'Could not save it')}
      onClose={close}
      onDone={() => void save()}
    >
      <Field
        kind={isSecret(key()) || isGoogle(key()) ? 'code' : 'text'}
        label="Name"
        value={edit()?.name ?? ''}
        error={sheet.wrong('name')}
        onChange={sheet.field('name')}
      />
      <Show when={isSecret(key())}>
        <Field
          kind="secret"
          label="Value"
          stored
          value={edit()?.value ?? ''}
          onChange={sheet.field('value')}
        />
      </Show>
      <Show when={isAppleKey(key())}>
        <Field
          kind="code"
          label="Key ID"
          value={edit()?.keyId ?? ''}
          error={sheet.wrong('keyId')}
          onChange={sheet.field('keyId')}
        />
        <Field
          kind="code"
          label="Issuer ID"
          value={edit()?.issuerId ?? ''}
          error={sheet.wrong('issuerId')}
          onChange={sheet.field('issuerId')}
        />
      </Show>
      <Show when={!isSecret(key())}>
        <Field
          kind="file"
          label={fileLabel()}
          accept={accept()}
          value={edit()?.files ?? []}
          error={sheet.wrong('files')}
          onChange={sheet.field('files')}
        />
      </Show>
      <Show when={isSigning(key())}>
        <Field
          kind="secret"
          label={android() ? 'Keystore password' : 'Certificate password'}
          stored
          value={edit()?.password ?? ''}
          error={sheet.wrong('password')}
          onChange={sheet.field('password')}
        />
      </Show>
      <Show when={android()}>
        <Field
          kind="code"
          label="Key alias"
          value={edit()?.keyAlias ?? ''}
          error={sheet.wrong('keyAlias')}
          onChange={sheet.field('keyAlias')}
        />
        <Field
          kind="secret"
          label="Key password (if different)"
          value={edit()?.keyPassword ?? ''}
          onChange={sheet.field('keyPassword')}
        />
      </Show>
      <Show when={ios()}>
        <Show when={stored().length > 0}>
          <Field
            kind="checks"
            label="Profiles to keep"
            value={kept(stored(), edit() ?? editOf(key()))}
            options={stored().map((id) => ({ id, title: id }))}
            onChange={(keep: Array<string>) =>
              sheet.field('dropped')(
                stored().filter((id) => !keep.includes(id)),
              )
            }
          />
        </Show>
        <Field
          kind="file"
          label="New profiles"
          accept=".mobileprovision"
          many
          value={edit()?.profiles ?? []}
          error={sheet.wrong('profiles')}
          onChange={sheet.field('profiles')}
        />
      </Show>
      <Show when={canMove(key()) && seesEveryApp(session().role)}>
        <Field
          kind="select"
          label="Who can use it"
          value={edit()?.who ?? EVERYONE}
          options={whoOptions()}
          onChange={sheet.field('who')}
        />
      </Show>
    </Sheet>
  )
}
