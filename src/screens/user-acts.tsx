// What an admin can do to an account, the same from the list and its page.
import type { User, UserRole } from '@oore/client/models'
import { copyText } from '../data/files'
import { session } from '../data/session'
import { signInAddress } from '../data/sign-in-address'
import { useUserActions } from '../data/user-actions'
import { isService, otherRoles, userName } from '../data/users'
import type { MenuItem } from '../kit'
import { useActionRunner } from './screen-helpers'

export function useUserMenu(actions: ReturnType<typeof useUserActions>) {
  const runner = useActionRunner()
  const move = (user: User, role: UserRole, title: string) => {
    const change = () => actions.setRole.mutate({ id: user.id, role })
    const says = {
      done: `${userName(user)} is now ${title}`,
      failed: 'Could not change the role',
    }
    // Admins can do nearly everything here, so nobody becomes one by a slip.
    return role === 'admin'
      ? runner.confirmAndRun(
          {
            title: `Make ${userName(user)} an admin?`,
            consequence: isService(user)
              ? 'Its tokens can then change every app, person and setting.'
              : 'They can then change every app, person and setting.',
            verb: 'Make Admin',
          },
          change,
          says,
        )
      : runner.run(change, says)
  }
  const disable = (user: User) =>
    runner.confirmAndRun(
      {
        title: `Disable ${userName(user)}?`,
        consequence: isService(user)
          ? 'Its tokens stop working until it is enabled again.'
          : 'They are signed out and cannot sign in until enabled again.',
        verb: 'Disable',
      },
      () => actions.disable.mutate(user.id),
      {
        done: `${userName(user)} is disabled`,
        failed: 'Could not disable the account',
      },
    )
  const uninvite = (user: User) =>
    runner.confirmAndRun(
      {
        title: `Cancel the invitation of ${userName(user)}?`,
        consequence: 'They cannot sign in until enabled again.',
        verb: 'Cancel invitation',
        keep: 'Keep',
      },
      () => actions.disable.mutate(user.id),
      {
        done: `Invitation of ${userName(user)} canceled`,
        failed: 'Could not cancel the invitation',
      },
    )
  const copy = (text: string, done: string) =>
    void runner.run(() => copyText(text), {
      done,
      failed: 'Could not copy',
    })
  const enable = (user: User) =>
    runner.run(() => actions.enable.mutate(user.id), {
      done: `${userName(user)} is enabled`,
      failed: 'Could not enable the account',
    })
  const address = signInAddress()
  return (user: User): Array<MenuItem> => {
    const email: Array<MenuItem> = isService(user)
      ? []
      : [{ title: 'Copy email', onAct: () => copy(user.email, 'Email copied') }]
    // Nobody changes their own role or shuts themselves out.
    if (user.role === 'owner' || user.id === session().userId) return email
    // Only the owner changes an admin.
    if (user.role === 'admin' && session().role !== 'owner') return email
    if (user.status === 'disabled') {
      return [{ title: 'Enable', onAct: () => void enable(user) }, ...email]
    }
    return [
      ...otherRoles(user, session().role).map((role) => ({
        title: `Make ${role.title}`,
        onAct: () => void move(user, role.id, role.title),
      })),
      ...(user.status === 'invited' && address
        ? [
            {
              title: 'Copy sign-in link',
              onAct: () => copy(address, 'Link copied'),
            },
          ]
        : []),
      ...email,
      user.status === 'invited'
        ? { title: 'Cancel invitation', onAct: () => void uninvite(user) }
        : { title: 'Disable', onAct: () => void disable(user) },
    ]
  }
}
