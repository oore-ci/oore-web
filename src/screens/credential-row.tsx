// One stored key in a list: what it is, who uses it, and what can be done
// with it. Its name leads to its own page.
import type { Credential } from '@oore/client/models'
import { createSignal, Show } from 'solid-js'
import type { Known } from '../data/credential-actions'
import {
  appsUsing,
  called,
  credentialLine,
  isLeftBehind,
  isSecret,
  isAccount,
  isShared,
  rowTitle,
} from '../data/credentials'
import { links } from '../data/links'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { expiryBand, expiryWords } from '../data/signing-expiry'
import { nowSeconds } from '../data/time'
import { joinMeta } from '../data/words'
import { Covers, Menu, Mono, Row, type MenuItem } from '../kit'
import { CredentialSheet } from './credential-sheet'
import { mayChange, useCredentialTools } from './credential-tools'

export function CredentialRow(props: {
  credential: Credential
  known: Known
  /** The app it is seen from, or nothing on the organization's page. */
  projectId: string | undefined
}) {
  const tools = useCredentialTools(props.known)
  const [editing, setEditing] = createSignal(false)
  const [opened, setOpened] = createSignal(false)
  const edit = () => {
    setOpened(true)
    setEditing(true)
  }
  const key = () => props.credential
  const inApp = () => props.projectId !== undefined
  const users = () => appsUsing(key().used_by ?? [])
  const expiry = () => {
    const at = key().expires_at
    const band = at ? expiryBand(at, nowSeconds()) : null
    return at && band
      ? { band, words: expiryWords('', at, nowSeconds()).trim() }
      : undefined
  }
  const menu = (): Array<MenuItem> => [
    ...(mayChange(key()) && !isLeftBehind(key())
      ? [{ title: 'Edit', onAct: edit }]
      : []),
    ...(inApp() && users().length > 0
      ? [
          {
            title: 'Remove from app',
            onAct: () => void tools.remove(key(), users()),
          },
        ]
      : []),
    ...(mayChange(key())
      ? [{ title: 'Delete', onAct: () => void tools.destroy(key()) }]
      : []),
  ]
  // One key has one page: an app's own in the app, a shared one in Settings,
  // which only an admin may open.
  const page = () =>
    links.credential(
      key().id,
      isShared(key())
        ? seesEveryApp(session().role)
          ? undefined
          : props.projectId
        : (key().project_id ?? props.projectId),
      isAccount(key()),
    )
  return (
    <>
      <Row
        state={expiry() && expiry()?.band !== 'month' ? 'bad' : undefined}
        title={isSecret(key()) ? <Mono>{key().name}</Mono> : rowTitle(key())}
        meta={joinMeta(credentialLine(key(), inApp()), expiry()?.words)}
        badge={
          inApp() && isShared(key())
            ? { is: 'none', text: 'Shared' }
            : undefined
        }
        drawing={
          !inApp() && users().length > 0 ? (
            <Covers apps={users().map((each) => each.app)} />
          ) : undefined
        }
        href={page()}
        at={key().updated_at}
      >
        <Show when={menu().length > 0}>
          <Menu label={`${called(key())} actions`} items={menu()} />
        </Show>
      </Row>
      {/* A long list does not hold a sheet for every row. */}
      <Show when={opened()}>
        <CredentialSheet
          open={editing()}
          credential={key()}
          onClose={() => setEditing(false)}
        />
      </Show>
    </>
  )
}
