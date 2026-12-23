// People by name. The daemon writes most of what somebody did under their
// email; whoever may see the accounts reads a name there instead, and the
// others what the email says of one, never the address.
import type { User } from '@oore/client/models'
import { getMeOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped } from './cache'
import { client } from './client'
import { links } from './links'
import { seesEveryApp } from './permissions'
import { session } from './session'
import { useEveryUser } from './use-every-user'
import { nameFrom, userName, type Named } from './users'

function find(users: ReadonlyArray<User>, email: string): User | undefined {
  return users.find((user) => user.email === email)
}

export function usePeople() {
  const admin = () => seesEveryApp(session().role)
  const listed = useEveryUser(admin)
  // Everyone may read their own name, whether or not they see the others.
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
  const known = (email: string) =>
    find((listed.isSuccess ? listed.data?.users : undefined) ?? [], email)
  const named: Named = (email) => {
    const user = known(email)
    if (user) return userName(user)
    const own = me.isSuccess ? me.data?.user : undefined
    if (own?.email === email) return userName(own)
    // An account that is gone has nothing but its email, for who may see it.
    return admin() && listed.isSuccess ? email : nameFrom(email)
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
