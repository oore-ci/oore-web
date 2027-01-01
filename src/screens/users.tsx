// Who is on this instance: people, then the service accounts tools use.
import type { User, UserRole } from '@oore/client/models'
import { createMemo, createSignal, Show } from 'solid-js'
import { answer, known } from '../data/answer'
import { appChoices } from '../data/apps'
import { links } from '../data/links'
import { needsApps, reach, uncounted } from '../data/memberships'
import { useMembershipActions, useMemberships } from '../data/use-memberships'
import { useUserActions } from '../data/user-actions'
import {
  emailsIn,
  givenRole,
  invitedLine,
  isService,
  joinedAt,
  notEmail,
  rolesGivenBy,
  split,
  userRole,
  userEmail,
  userName,
  userStanding,
} from '../data/users'
import { session } from '../data/session'
import { useEveryApp } from '../data/use-every-app'
import { signInAddress } from '../data/sign-in-address'
import { useEveryUser } from '../data/use-every-user'
import {
  Badge,
  Button,
  Chip,
  Coming,
  Copy,
  Field,
  Lines,
  Page,
  Row,
  Sheet,
  Table,
  useOverlays,
  When,
  type Column,
} from '../kit'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'
import { useUserMenu } from './user-acts'

interface Adding {
  /** A person is invited by email; a service account is named. */
  what: 'person' | 'service'
  name: string
  role: UserRole
  /** The apps they are let into at once. */
  apps: Array<string>
}

/** Nobody reads mail sent to a service account, so it says what it is. */
const addressOf = (user: User) =>
  isService(user) ? 'Service account' : userEmail(user)

export default function Users() {
  const overlays = useOverlays()
  const actions = useUserActions()
  const listed = useEveryUser()
  const everyone = createMemo(() => {
    const { people, services } = split(listed.data?.users ?? [])
    return [...people, ...services]
  })
  const granting = useMembershipActions()
  const sheet = useSheetDraft<Adding>(
    actions.invite,
    actions.addService,
    actions.setRole,
    granting.grant,
  )
  const adding = sheet.draft

  const menu = useUserMenu(actions)
  // It is asked while the list is still on its way, and must not wait for it.
  const memberships = useMemberships(() =>
    (known(listed)?.users ?? []).some(uncounted),
  )
  const everyApp = useEveryApp(sheet.isOpen)
  const columns: [Column<User>, ...Array<Column<User>>] = [
    {
      title: 'User',
      grow: 2,
      cell: (user) => (
        <Lines phone={{ under: [addressOf(user)] }}>{userName(user)}</Lines>
      ),
      sort: (a, b) => userName(a).localeCompare(userName(b)),
    },
    {
      title: 'Email',
      grow: 2,
      cut: true,
      cell: (user) => <Lines quiet={isService(user)}>{addressOf(user)}</Lines>,
    },
    {
      title: 'Role',
      keep: true,
      // Without an account that works there is no role to have.
      cell: (user) => (
        <Lines phone={{ under: [userStanding(user)] }}>
          {user.status === 'disabled' ? '–' : <Chip>{userRole(user)}</Chip>}
        </Lines>
      ),
      sort: (a, b) => userRole(a).localeCompare(userRole(b)),
    },
    {
      title: 'Apps',
      // Owners and admins are in all of them.
      cell: (user) =>
        uncounted(user) && memberships.isError
          ? 'Did not load'
          : (reach(
              user,
              memberships.isSuccess ? answer(memberships) : undefined,
            ) ?? <Coming />),
    },
    {
      title: 'Status',
      cell: (user) => (
        <Badge
          is={
            user.status === 'disabled'
              ? 'skip'
              : user.status === 'invited'
                ? 'need'
                : 'none'
          }
          text={userStanding(user) ?? 'Active'}
        />
      ),
    },
    {
      title: 'Joined',
      cell: (user) => {
        const at = joinedAt(user)
        return at ? <When at={at} /> : 'Not yet'
      },
      sort: (a, b) => a.created_at - b.created_at,
    },
  ]

  // Oore sends no email, so the address is what the invited people need.
  const [invited, setInvited] = createSignal<Array<string>>([])
  const [telling, setTelling] = createSignal(false)

  /** Who this sheet made already, so trying again does not make them twice. */
  const made = new Map<string, Pick<User, 'id' | 'role'>>()
  const add = async () => {
    const now = adding()
    if (!now) return
    const names = now.what === 'person' ? emailsIn(now.name) : [now.name.trim()]
    const wrong = now.what === 'person' ? notEmail(names) : undefined
    if (wrong || !names[0]) {
      sheet.refuse(
        'name',
        wrong
          ? `${wrong} is not an email`
          : now.what === 'person'
            ? 'Type an email'
            : 'Type a name',
      )
      return
    }
    const send = (name: string) =>
      now.what === 'person'
        ? actions.invite.mutate({ email: name, role: now.role })
        : actions.addService.mutate({ name, role: now.role })
    await sheet.submit(
      async () => {
        // An old refusal must not stand in for what this try says.
        granting.grant.reset()
        actions.setRole.reset()
        for (const name of names) {
          const had = made.get(name)
          if (had?.role === now.role) continue
          const { user } = await (had
            ? actions.setRole.mutate({ id: had.id, role: now.role })
            : send(name))
          made.set(name, { id: user.id, role: now.role })
        }
        if (now.apps.length > 0 && needsApps(now.role)) {
          await granting.grant.mutate({
            userIds: names.flatMap((name) => made.get(name)?.id ?? []),
            appIds: now.apps,
            role: now.role === 'developer' ? 'developer' : 'viewer',
          })
        }
      },
      () => {
        if (now.what === 'person') {
          setInvited(names)
          setTelling(true)
        } else overlays.notify(`${names[0]} added`)
      },
    )
  }
  const sending = () =>
    [granting.grant, actions.setRole].find(
      (each) => each.isError || each.isPending,
    ) ?? (adding()?.what === 'service' ? actions.addService : actions.invite)
  const open = (what: Adding['what']) => {
    made.clear()
    sheet.open({ what, name: '', role: 'developer', apps: [] })
  }
  useAskedToAdd(() => open('person'))

  return (
    <Page
      title="Users"
      action={{
        verb: 'Invite user',
        icon: 'plus',
        onAct: () => open('person'),
      }}
      other={{
        verb: 'Add service account',
        onAct: () => open('service'),
      }}
    >
      <Table
        label="Users"
        columns={columns}
        items={everyone()}
        id={(user) => user.id}
        face={userName}
        href={(user) => links.user(user.id)}
        menu={menu}
        find={{
          label: 'Search users',
          text: (user) => `${userName(user)} ${user.email} ${userRole(user)}`,
        }}
        total={everyone().length}
      />
      <Sheet
        open={sheet.isOpen()}
        title={
          adding()?.what === 'service' ? 'Add service account' : 'Invite user'
        }
        verb={adding()?.what === 'service' ? 'Add' : 'Invite'}
        pending={sending().isPending}
        error={sheet.error(sending(), 'Could not add the account')}
        onClose={sheet.close}
        onDone={() => void add()}
      >
        <Field
          kind="text"
          label={adding()?.what === 'service' ? 'Name' : 'Emails'}
          like={adding()?.what === 'service' ? undefined : 'emails'}
          value={adding()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Field
          kind="select"
          label="Role"
          value={adding()?.role ?? 'developer'}
          options={rolesGivenBy(session().role)}
          onChange={(next) => {
            const role = givenRole(next)
            if (role) sheet.patch({ role })
          }}
        />
        <Show when={needsApps(adding()?.role ?? 'developer')}>
          <Field
            kind="checks"
            label="Apps"
            value={adding()?.apps ?? []}
            options={appChoices(known(everyApp)?.projects ?? [])}
            onChange={sheet.field('apps')}
          />
        </Show>
      </Sheet>
      <Sheet
        open={telling()}
        title={invitedLine(invited())}
        verb="Done"
        reads
        onClose={() => setTelling(false)}
        onDone={() => setTelling(false)}
      >
        <Show
          when={signInAddress()}
          fallback={
            <Row state="need" title="Others cannot open localhost">
              <Show when={session().role === 'owner'}>
                <Button href={links.general()}>Set an address</Button>
              </Show>
            </Row>
          }
        >
          {(address) => (
            <Row title="Send them this link">
              <Copy value={address()} label="Sign-in link" />
            </Row>
          )}
        </Show>
        <Row title="Oore does not email invitations" />
      </Sheet>
    </Page>
  )
}
