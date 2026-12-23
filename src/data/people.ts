// People by name. The daemon writes most of what somebody did under their
// email; whoever may see the accounts reads a name there instead.
import type { User } from '@oore/client/models'
import { getMeOptions, listUsersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional, scoped, when } from './cache'
import { client } from './client'
import { links } from './links'
import { seesEveryApp } from './permissions'
import { session } from './session'
import { userName, type Named } from './users'

const MOST = 200

function find(users: ReadonlyArray<User>, email: string): User | undefined {
  return users.find((user) => user.email === email)
}

export function usePeople() {
  const listed = useQuery(() =>
    when(
      optional(listUsersOptions({ client: client(), query: { limit: MOST } })),
      seesEveryApp(session().role),
    ),
  )
  // Everyone may read their own name, whether or not they see the others.
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
  const known = (email: string) =>
    find((listed.isSuccess ? listed.data?.users : undefined) ?? [], email)
  const named: Named = (email) => {
    const user = known(email)
    if (user) return userName(user)
    const own = me.isSuccess ? me.data?.user : undefined
    return own?.email === email ? userName(own) : email
  }
  return {
    named,
    /** Their page, for whoever may open it. */
    page: (email: string) => {
      const user = known(email)
      return user && links.user(user.id)
    },
  }
}
