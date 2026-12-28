// Sending a finished build to a store. The upload is a build of its own, so
// what shows builds and releases is asked for again.
import type { SendBuildRequest } from '@oore/client/models'
import { sendBuild } from '@oore/client/operations'
import { client } from './client'
import { mutateAction } from './refresh'

export function useSendToStore(buildId: () => string) {
  return mutateAction(
    (body: SendBuildRequest) =>
      sendBuild({ client: client(), path: { build_id: buildId() }, body }),
    'Builds',
    'Releases',
    'Inbox',
  )
}
