// Deleting a stored secret, Google account or App Store key: the question
// says what stops working, or what takes over.
import type { Credential } from '@oore/client/models'
import { useCredentialActions, type Known } from '../data/credential-actions'
import { deletionOf } from '../data/credentials'
import { useActionRunner } from './screen-helpers'

export function useCredentialRemoval(known: Known, inApp: () => boolean) {
  const runner = useActionRunner()
  const { remove } = useCredentialActions()
  return (credential: Credential) => {
    const { consequence, force } = deletionOf(credential, known.all(), inApp())
    return runner.confirmAndRun(
      {
        title: `Delete ${credential.name}?`,
        consequence,
        verb: force ? 'Delete anyway' : 'Delete',
        danger: true,
      },
      () => remove.mutate({ credential, force }),
      {
        done: `${credential.name} is deleted`,
        failed: `Could not delete ${credential.name}`,
      },
    )
  }
}
