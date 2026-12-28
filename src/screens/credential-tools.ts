// What a person can do with one stored key, from its row or its page: change
// it, take it from the apps that use it, and then delete it.
import type { Credential } from '@oore/client/models'
import { useCredentialActions, type Known } from '../data/credential-actions'
import {
  appsUsing,
  blockedDeletion,
  called,
  deletionOf,
  goesWith,
  holding,
  isShared,
  removalOf,
  type AppUsing,
} from '../data/credentials'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { useActionRunner } from './screen-helpers'

/** An app's own is its maintainers' to change, a shared one an admin's. */
export const mayChange = (credential: Credential): boolean =>
  !isShared(credential) || seesEveryApp(session().role)

export function useCredentialTools(known: Known) {
  const runner = useActionRunner()
  const actions = useCredentialActions()
  const detach = (credential: Credential, from: ReadonlyArray<AppUsing>) => {
    const one = from.length === 1 ? from[0].app : undefined
    const goes = goesWith(credential, credential.used_by ?? [])
    return {
      work: () =>
        goes
          ? actions.detachLast.mutate(credential.id)
          : actions.detach.mutate({ id: credential.id, projectId: one?.id }),
      messages: {
        done: goes
          ? `${called(credential)} is deleted`
          : `${called(credential)} is removed from ${one?.name ?? `${from.length} apps`}`,
        failed: `Could not remove ${called(credential)}`,
      },
    }
  }
  const remove = (credential: Credential, from: ReadonlyArray<AppUsing>) => {
    const { messages, work } = detach(credential, from)
    return runner.confirmAndRun(
      { ...removalOf(credential, from), danger: true },
      work,
      messages,
    )
  }
  /** Answers whether it is gone. */
  const destroy = async (credential: Credential): Promise<boolean> => {
    const users = appsUsing(holding(credential, known.all()))
    if (users.length > 0) {
      const { messages, work } = detach(credential, users)
      const done = await runner.confirmAndRun(
        { ...blockedDeletion(credential, users), danger: true },
        work,
        messages,
      )
      return Boolean(done?.deleted)
    }
    const gone = await runner.confirmAndRun(
      { ...deletionOf(credential, known.all()), danger: true },
      () => actions.remove.mutate(credential.id),
      {
        done: `${called(credential)} is deleted`,
        failed: `Could not delete ${called(credential)}`,
      },
    )
    return gone !== undefined
  }
  return { destroy, remove }
}
