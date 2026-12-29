// Connect source: GitHub, GitLab, or a folder where Oore builds from those.
import type { Integration } from '@oore/client/models'
import { getExternalAccessNetworkSettingsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { leaveFor } from '../data/leaving'
import { links } from '../data/links'
import { session } from '../data/session'
import { useSourceActions } from '../data/source-actions'
import {
  endpoints,
  gitlabBody,
  kindsFor,
  newSource,
  SIGN_INS,
  sourceError,
  sourceKind,
  TOKEN_SCOPES,
  tokenPage,
  type SourceEdit,
} from '../data/sources'
import { useAddsFromFolder } from '../data/use-add-app'
import { Callout, Copy, Field, Row, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

export function ConnectSource(props: {
  open: boolean
  title?: string
  onClose: () => void
  /** GitLab is there. GitHub is left for instead, and comes back by itself. */
  onConnected: (source: Integration) => void
}) {
  const overlays = useOverlays()
  const actions = useSourceActions()
  const network = useQuery(() =>
    optional(getExternalAccessNetworkSettingsOptions({ client: client() })),
  )
  const folder = useAddsFromFolder()
  const urls = () =>
    endpoints(answer(network)?.settings.public_url, session().instance.baseUrl)
  const sheet = useSheetDraft<SourceEdit>(
    actions.github,
    actions.gitlab,
    actions.folder,
  )
  const edit = sheet.draft
  const asked = () => {
    const kind = edit()?.kind
    if (kind === 'github') return actions.github
    return kind === 'gitlab' ? actions.gitlab : actions.folder
  }
  createEffect(
    () => props.open,
    (open) => {
      if (open) sheet.open(newSource(folder() ? 'local_git' : 'github'))
    },
  )
  const close = () => {
    sheet.close()
    props.onClose()
  }
  const connect = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(sourceError(now, !folder()))) return
    try {
      if (now.kind === 'github') {
        const said = await actions.github.mutate({
          webhook_url: urls().githubWebhook,
          redirect_url: `${location.origin}${links.sources()}`,
        })
        leaveFor(said.create_url)
        return
      }
      if (now.kind === 'gitlab') {
        const { integration } = await actions.gitlab.mutate(gitlabBody(now))
        sheet.closeAnd(() => props.onConnected(integration))
        return
      }
      await actions.folder.mutate({
        repository_path: now.path.trim(),
        display_name: now.name.trim() || undefined,
      })
      close()
      overlays.notify(`${now.name.trim() || now.path.trim()} added`)
    } catch {
      // The sheet stays open and says so.
    }
  }

  return (
    <Sheet
      open={sheet.isOpen()}
      title={props.title ?? 'Connect source'}
      verb={sheet.draft()?.kind === 'github' ? 'Continue on GitHub' : 'Connect'}
      pending={asked().isPending}
      error={sheet.error(asked(), 'Could not connect the source')}
      onClose={close}
      onDone={() => void connect()}
    >
      <Field
        kind="select"
        label="Provider"
        value={sheet.draft()?.kind ?? 'github'}
        options={kindsFor(folder())}
        error={sheet.wrong('kind')}
        onChange={(next) => {
          const kind = sourceKind(next)
          if (kind) sheet.patch({ kind })
        }}
      />
      <Show when={sheet.draft()?.kind === 'gitlab'}>
        <Field
          kind="text"
          label="Host"
          value={sheet.draft()?.host ?? ''}
          error={sheet.wrong('host')}
          onChange={sheet.field('host')}
        />
        <Field
          kind="select"
          label="Authentication"
          value={sheet.draft()?.signIn ?? 'personal_token'}
          options={SIGN_INS}
          onChange={sheet.field('signIn')}
        />
        <Show
          when={sheet.draft()?.signIn === 'oauth_app'}
          fallback={
            <>
              <Show when={tokenPage(sheet.draft()?.host ?? '')}>
                {(page) => (
                  <Callout
                    is="none"
                    title="Create a token in GitLab"
                    acts={[
                      {
                        verb: 'Open GitLab',
                        icon: 'out',
                        onAct: () =>
                          void window.open(page(), '_blank', 'noopener'),
                      },
                    ]}
                  >
                    {TOKEN_SCOPES}
                  </Callout>
                )}
              </Show>
              <Field
                kind="secret"
                label="Access token"
                value={sheet.draft()?.token ?? ''}
                error={sheet.wrong('token')}
                onChange={sheet.field('token')}
              />
            </>
          }
        >
          <Row title="Callback URL">
            <Copy value={urls().gitlabCallback} label="Callback URL" />
          </Row>
          <Field
            kind="code"
            label="Application ID"
            value={sheet.draft()?.clientId ?? ''}
            error={sheet.wrong('clientId')}
            onChange={sheet.field('clientId')}
          />
          <Field
            kind="secret"
            label="Secret"
            value={sheet.draft()?.clientSecret ?? ''}
            error={sheet.wrong('clientSecret')}
            onChange={sheet.field('clientSecret')}
          />
        </Show>
      </Show>
      <Show when={sheet.draft()?.kind === 'local_git'}>
        <Field
          kind="code"
          label="Folder"
          placeholder="/Users/you/code/app"
          value={sheet.draft()?.path ?? ''}
          error={sheet.wrong('path')}
          onChange={sheet.field('path')}
        />
        <Field
          kind="text"
          label="Name"
          value={sheet.draft()?.name ?? ''}
          onChange={sheet.field('name')}
        />
      </Show>
    </Sheet>
  )
}
