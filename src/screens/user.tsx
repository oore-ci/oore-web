// One account: what it may do here, and the apps it is in.
import type { ProjectRole, User } from '@oore/client/models'
import { listAuditLogsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { appChoices } from '../data/apps'
import { APP_ROLES, roleTitle, rolesFor } from '../data/app-actions'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { needsApps, type Membership } from '../data/memberships'
import { useMembershipActions, useUserApps } from '../data/use-memberships'
import { ago, nowSeconds, since } from '../data/time'
import { useEveryApp } from '../data/use-every-app'
import { useEveryUser } from '../data/use-every-user'
import { useUserActions } from '../data/user-actions'
import {
  isService,
  userEmail,
  userName,
  userRole,
  userStanding,
} from '../data/users'
import {
  Empty,
  Field,
  Menu,
  Page,
  Row,
  Section,
  Sheet,
  type Act,
  type Fact,
  type MenuItem,
} from '../kit'
import { AuditEntry } from './audit-entry'
import { DetailRoute } from './detail-route'
import { useActionRunner, useSheetDraft } from './screen-helpers'
import { useUserMenu } from './user-acts'

const DEEDS = 8

function useUser(id: string) {
  const listed = useEveryUser()
  return {
    get data() {
      return listed.data?.users.find((user) => user.id === id)
    },
  }
}

/** The last things they did. It waits for nothing and holds up nothing. */
function Deeds(props: { userId: string }) {
  const asked = useQuery(() =>
    optional(
      listAuditLogsOptions({
        client: client(),
        query: { actor_id: props.userId, limit: DEEDS },
      }),
    ),
  )
  const deeds = () => answer(asked)?.entries ?? []
  return (
    <Show when={deeds().length > 0}>
      <Section
        title="Lately"
        all={{ title: 'Audit log', href: links.auditLog(props.userId) }}
      >
        <For each={deeds()} keyed={(entry) => String(entry.id)}>
          {(entry) => (
            <AuditEntry
              row={{ entry: entry(), repeats: [] }}
              when={since(entry().created_at)}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

function UserPage(props: { user: User }) {
  const runner = useActionRunner()
  const user = () => props.user
  const accountMenu = useUserMenu(useUserActions())
  const actions = useMembershipActions()
  const member = () => needsApps(user().role)
  const asked = useUserApps(() => user().id, member)
  const everyApp = useEveryApp()
  // An older daemon takes a question per app, so the person is drawn first.
  const known = () => asked.isSuccess
  const mine = createMemo(() => (known() ? (answer(asked) ?? []) : []))
  const others = createMemo(() => {
    const has = new Set(mine().map((membership) => membership.app.id))
    return appChoices(
      (
        (everyApp.isSuccess ? answer(everyApp) : undefined)?.projects ?? []
      ).filter((app) => !has.has(app.id)),
    )
  })
  const sheet = useSheetDraft<{ apps: Array<string>; role: ProjectRole }>(
    actions.grant,
  )
  const roles = () => rolesFor(user().role)
  const add = (): Act | undefined =>
    member() && user().status !== 'disabled'
      ? {
          verb: 'Add to apps',
          pending: asked.isPending,
          onAct: () =>
            sheet.open({
              apps: [],
              role: roles().some((role) => role.id === 'developer')
                ? 'developer'
                : 'viewer',
            }),
        }
      : undefined
  const save = async () => {
    const now = sheet.draft()
    if (!now) return
    if (now.apps.length === 0) {
      sheet.refuse('apps', 'Pick an app')
      return
    }
    await sheet.submit(() =>
      actions.grant.mutate({
        userIds: [user().id],
        appIds: now.apps,
        role: now.role,
      }),
    )
  }
  const change = (at: Membership, role: ProjectRole) =>
    runner.run(
      () =>
        actions.change.mutate({ userId: user().id, appId: at.app.id, role }),
      {
        done: `${roleTitle(role)} in ${at.app.name}`,
        failed: 'Could not change the role',
      },
    )
  const remove = (at: Membership) =>
    runner.confirmAndRun(
      {
        title: `Remove from ${at.app.name}?`,
        consequence: `${userName(user())} loses access to ${at.app.name}.`,
        verb: 'Remove',
        danger: true,
      },
      () => actions.remove.mutate({ userId: user().id, appId: at.app.id }),
      { failed: 'Could not remove them' },
    )
  const menu = (at: Membership): Array<MenuItem> => [
    ...roles()
      .filter((role) => role.id !== at.role)
      .map((role) => ({
        title: `Make ${role.title.toLowerCase()}`,
        onAct: () => void change(at, role.id),
      })),
    { title: 'Remove', onAct: () => void remove(at) },
  ]
  const facts = (): Array<Fact> =>
    [
      { label: 'Role', value: userRole(user()) },
      { label: 'Email', value: userEmail(user()) },
      { label: 'Standing', value: userStanding(user()) },
      { label: 'Joined', value: ago(nowSeconds() - user().created_at) },
    ].flatMap((fact) =>
      fact.value ? [{ label: fact.label, value: fact.value }] : [],
    )

  return (
    <Page
      title={userName(user())}
      crumbs={[
        { title: 'Users', href: links.users() },
        { title: userName(user()) },
      ]}
      about={isService(user()) ? 'Service account' : 'Person'}
      facts={facts()}
      action={add()}
      menu={accountMenu(user())}
    >
      <Section
        title="Apps"
        count={member() && known() ? mine().length : undefined}
      >
        <Show
          when={member()}
          fallback={<Empty title={`${userRole(user())}s are in every app`} />}
        >
          <For
            each={mine()}
            keyed={(at) => at.app.id}
            fallback={
              <Show
                when={known()}
                fallback={
                  <Empty
                    title={asked.isError ? 'Apps did not load' : 'Loading apps'}
                    action={
                      asked.isError
                        ? {
                            verb: 'Try again',
                            pending: asked.isFetching,
                            onAct: () => void asked.refetch(),
                          }
                        : undefined
                    }
                  />
                }
              >
                <Empty title="Not in any app yet" />
              </Show>
            }
          >
            {(at) => (
              <Row
                app={at().app}
                title={at().app.name}
                meta={roleTitle(at().role)}
                href={links.app(at().app.id)}
              >
                <Menu label={`${at().app.name} actions`} items={menu(at())} />
              </Row>
            )}
          </For>
        </Show>
      </Section>
      <Deeds userId={user().id} />
      <Sheet
        open={sheet.isOpen()}
        title={`Add ${userName(user())} to apps`}
        verb="Add"
        pending={actions.grant.isPending}
        error={sheet.error(actions.grant, 'Could not add them')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="select"
          label="Role"
          value={sheet.draft()?.role ?? 'viewer'}
          options={roles()}
          onChange={(next) => {
            const role = APP_ROLES.find((each) => each.id === next)?.id
            if (role) sheet.patch({ role })
          }}
        />
        <Field
          kind="checks"
          label="Apps"
          value={sheet.draft()?.apps ?? []}
          options={others()}
          error={sheet.wrong('apps')}
          onChange={sheet.field('apps')}
        />
      </Sheet>
    </Page>
  )
}

export default function UserScreen() {
  return (
    <DetailRoute param="userId" ask={useUser}>
      {(user) => <UserPage user={user()} />}
    </DetailRoute>
  )
}
