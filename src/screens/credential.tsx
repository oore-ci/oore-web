// One stored key: what it is, who last changed it, and every app and file
// that uses it, which is what must let go of it before it can be deleted.
import type { Credential } from '@oore/client/models'
import { useNavigate, useParams } from '@solidjs/router'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { useCredentials, type Known } from '../data/credential-actions'
import {
  appsUsing,
  isAccount,
  isAppleKey,
  isGoogle,
  isLeftBehind,
  isShared,
  isSigning,
  KINDS,
  standIn,
  type AppUsing,
} from '../data/credentials'
import { links } from '../data/links'
import { expiryBand, expiryWords } from '../data/signing-expiry'
import { dateName, nowSeconds } from '../data/time'
import { useAppList } from '../data/use-every-app'
import { joinMeta, sentence } from '../data/words'
import {
  Button,
  Empty,
  type Fact,
  Icon,
  type MenuItem,
  Mono,
  Page,
  Row,
  Section,
  When,
} from '../kit'
import { CredentialSheet, useIdentity } from './credential-sheet'
import { mayChange, useCredentialTools } from './credential-tools'
import { DetailRoute } from './detail-route'

function CredentialPage(props: {
  data: { credential: Credential; known: Known }
  projectId: string | undefined
}) {
  const navigate = useNavigate()
  const key = () => props.data.credential
  const tools = useCredentialTools(props.data.known)
  const [editing, setEditing] = createSignal(false)
  const identity = useIdentity(key)
  const apps = useAppList()
  const inApp = () => {
    const id = props.projectId
    if (id === undefined) return undefined
    const name =
      apps().find((app) => app.id === id)?.name ??
      key().project_name ??
      (key().used_by ?? []).find((use) => use.project_id === id)?.project_name
    return { id, name: name ?? 'App' }
  }
  const back = () =>
    props.projectId === undefined
      ? isAccount(key())
        ? links.storeAccounts()
        : links.secrets()
      : isAccount(key())
        ? links.appStores(props.projectId)
        : links.appCredentials(props.projectId)
  const kept = () =>
    isAccount(key()) ? 'Store accounts' : 'Signing and secrets'
  const crumbs = () => {
    const app = inApp()
    return app
      ? [
          { title: 'Apps', href: links.apps() },
          { title: app.name, href: links.app(app.id) },
          { title: kept(), href: back() },
        ]
      : [{ title: kept(), href: back() }]
  }
  const users = createMemo(() => appsUsing(key().used_by ?? []))
  const files = () => key().named_in ?? []
  const profiles = () => identity()?.profiles ?? []
  const wider = () => standIn(key(), props.data.known.all())
  const editable = () => mayChange(key()) && !isLeftBehind(key())

  const detailName = () => {
    if (isAppleKey(key())) return 'Key ID'
    if (isGoogle(key())) return 'Account'
    return key().kind === 'android_keystore' ? 'Key alias' : 'Apple team'
  }
  const who = () => {
    const app = key().project_name
    if (isShared(key())) return 'Every app'
    return key().pipeline_name ? `${key().pipeline_name} of ${app}` : app
  }
  const facts = (): Array<Fact> => {
    const { detail, expires_at, issuer_id, updated_by } = key()
    const file = identity()?.filename
    return [
      { label: 'Who can use it', value: who() },
      ...(detail
        ? [{ label: detailName(), value: <Mono>{detail}</Mono> }]
        : []),
      ...(issuer_id
        ? [{ label: 'Issuer ID', value: <Mono>{issuer_id}</Mono> }]
        : []),
      ...(file ? [{ label: 'File', value: <Mono>{file}</Mono> }] : []),
      ...(expires_at
        ? [{ label: 'Expires', value: dateName(expires_at) }]
        : []),
      ...(updated_by ? [{ label: 'Changed by', value: updated_by }] : []),
      { label: 'Changed', value: <When at={key().updated_at} /> },
      { label: 'Added', value: <When at={key().created_at} /> },
    ]
  }
  const state = () => {
    const at = key().expires_at
    const band = at ? expiryBand(at, nowSeconds()) : null
    if (!at || !band) return undefined
    return {
      is: band === 'month' ? ('wait' as const) : ('bad' as const),
      text: sentence(expiryWords('', at, nowSeconds()).trim()),
    }
  }
  const destroy = async () => {
    if (await tools.destroy(key())) navigate(back())
  }
  const remove = async (from: ReadonlyArray<AppUsing>) => {
    if ((await tools.remove(key(), from))?.deleted) navigate(back())
  }
  const menu = (): Array<MenuItem> => [
    ...(users().length > 0 && (mayChange(key()) || props.projectId)
      ? [
          {
            title:
              users().length === 1
                ? `Remove from ${users()[0].app.name}`
                : `Remove from ${users().length} apps`,
            onAct: () => void remove(users()),
          },
        ]
      : []),
    ...(mayChange(key())
      ? [{ title: 'Delete', onAct: () => void destroy() }]
      : []),
  ]

  return (
    <Page
      title={key().name}
      app={inApp()}
      crumbs={crumbs()}
      meta={joinMeta(
        KINDS[key().kind],
        props.projectId !== undefined && isShared(key()) && 'Shared',
      )}
      state={state()}
      facts={facts()}
      action={
        editable()
          ? {
              verb: 'Edit',
              icon: 'edit',
              bare: true,
              plain: true,
              onAct: () => void setEditing(true),
            }
          : undefined
      }
      menu={menu()}
    >
      <Section title="Used by" count={users().length || undefined}>
        <Show when={users().length === 0}>
          <Empty title={wider() ? 'Not in use' : 'No app uses it'} />
        </Show>
        <For each={users()} keyed={(user) => user.app.id}>
          {(user) => (
            <Row
              app={user().app}
              title={user().app.name}
              meta={joinMeta(...user().what)}
              href={links.app(user().app.id)}
            >
              <Button
                quiet
                label={`Remove from ${user().app.name}`}
                onClick={() => void remove([user()])}
              >
                <Icon name="close" />
              </Button>
            </Row>
          )}
        </For>
      </Section>
      <Show when={files().length > 0}>
        <Section title="Named in workflow files" count={files().length}>
          <For
            each={files()}
            keyed={(file) => `${file.project_id}/${file.path}`}
          >
            {(file) => (
              <Row
                app={{ id: file().project_id, name: file().project_name }}
                title={<Mono>{file().path}</Mono>}
                meta={file().project_name}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={isSigning(key()) && profiles().length > 0}>
        <Section title="Profiles" count={profiles().length}>
          <For each={profiles()} keyed={(profile) => profile.bundle_id}>
            {(profile) => (
              <Row
                title={<Mono>{profile().bundle_id}</Mono>}
                meta={profile().profile_name}
                end={
                  profile().expires_at
                    ? {
                        text: sentence(
                          expiryWords(
                            '',
                            profile().expires_at ?? 0,
                            nowSeconds(),
                          ).trim(),
                        ),
                        bad: ['expired', 'week'].includes(
                          expiryBand(profile().expires_at ?? 0, nowSeconds()) ??
                            '',
                        ),
                      }
                    : undefined
                }
              />
            )}
          </For>
        </Section>
      </Show>
      <CredentialSheet
        open={editing()}
        credential={key()}
        onClose={() => setEditing(false)}
      />
    </Page>
  )
}

export default function CredentialScreen() {
  const params = useParams()
  const ask = (id: string) => {
    const known = useCredentials(() => params.projectId)
    const data = createMemo(() => {
      const credential = known.all().find((each) => each.id === id)
      return credential ? { credential, known } : undefined
    })
    return {
      get data() {
        return data()
      },
    }
  }
  return (
    <DetailRoute param="credentialId" ask={ask}>
      {(data) => <CredentialPage data={data()} projectId={params.projectId} />}
    </DetailRoute>
  )
}
