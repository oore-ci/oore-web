// Adding an app: which way this Oore adds one, and the requests.
import type { CreateProjectRequest } from '@oore/client/models'
import {
  createProject,
  createSampleProject,
  refreshRepositoryConfigFiles,
} from '@oore/client/operations'
import {
  getSetupStatusOptions,
  listIntegrationsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { addsFromFolder } from './add-app'
import { answer, unanswered } from './answer'
import { optional, scoped, spared, unsigned, when } from './cache'
import { client } from './client'
import { can } from './permissions'
import { session } from './session'
import { mutateActionAsked } from './refresh'

/**
 * Whether apps come from folders on this Mac. Read without waiting: the
 * sheet is part of a page already on screen.
 */
export function useAddsFromFolder(): () => boolean {
  const status = useQuery(() =>
    spared(unsigned(scoped(getSetupStatusOptions({ client: client() })))),
  )
  return () => addsFromFolder(status.isSuccess ? status.data : undefined)
}

/**
 * Whether there is no source to add an app from, for someone who can connect
 * one. Undefined until it is known.
 */
export function useLacksSource(asked: () => boolean) {
  const folder = useAddsFromFolder()
  const asks = () =>
    asked() && !folder() && can(session().role, 'integrations:write')
  const sources = useQuery(() =>
    when(
      optional(
        listIntegrationsOptions({ client: client(), query: { limit: 1 } }),
      ),
      asks(),
    ),
  )
  return () => {
    if (!asks() || unanswered(sources)) return asked() ? false : undefined
    const found = answer(sources, asks())
    return found && found.integrations.length === 0
  }
}

/**
 * Adds the app and looks for its workflow files, which adds a pipeline for
 * each. Where that does not work, the app is there and asks for one.
 */
export function useAddApp() {
  return mutateActionAsked(
    async (body: CreateProjectRequest) => {
      const { project } = await createProject({ client: client(), body })
      const path = { project_id: project.id }
      const read = await refreshRepositoryConfigFiles({
        client: client(),
        path,
      }).catch(() => undefined)
      const pipelines = (read?.files ?? []).flatMap((file) => file.pipelines)
      return { project, pipelines }
    },
    // Only the list of apps changed; nothing is cached for the new one.
    'listProjects',
  )
}

/** Local Only: a Flutter app the daemon creates, to see a first build. */
export function useAddSampleApp() {
  return mutateActionAsked(
    () => createSampleProject({ client: client() }),
    'listProjects',
  )
}
