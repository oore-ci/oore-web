// The files of several builds in one request.
import { listBuildArtifacts } from '@oore/client/operations'
import { useQuery } from '@tanstack/solid-query'
import { spared } from './cache'
import { client } from './client'
import { session } from './session'

/** `ids` are the builds, with a space between. Nothing is asked for none. */
export function useFilesOfBuilds(ids: () => string) {
  return useQuery(() => {
    const api = client()
    const asked = ids()
    const { instance, token } = session()
    return spared({
      queryKey: [
        instance.id,
        { _id: 'filesOfBuilds', tags: ['Artifacts'] },
        asked,
      ],
      enabled: !!token && asked !== '',
      queryFn: async ({ signal }) => {
        const { artifacts } = await listBuildArtifacts({
          client: api,
          body: { build_ids: asked.split(' ') },
          signal,
        })
        return artifacts
      },
    })
  })
}
