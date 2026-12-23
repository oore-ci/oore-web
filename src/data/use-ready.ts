// Asking for the files behind Home's "Ready to install".
import type { Build, Project } from '@oore/client/models'
import { listBuildArtifacts } from '@oore/client/operations'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { spared } from './cache'
import { client } from './client'
import { thisDevice } from './installs'
import { goodBuilds, readyToInstall, type Ready } from './ready'
import { session } from './session'
import { nowSeconds } from './time'

/**
 * Read it under `<Loading>`: the first answer is waited for, so nothing is
 * pushed down. After a new build the old rows stand until its files are known.
 */
export function useReady(
  apps: () => ReadonlyArray<Project>,
  builds: () => ReadonlyArray<Build>,
): () => Array<Ready> {
  const good = createMemo(() => goodBuilds(apps(), builds()))
  const ids = createMemo(() =>
    good()
      .map((build) => build.id)
      .join(' '),
  )
  const files = useQuery(() => {
    const api = client()
    const asked = ids()
    const { instance, token } = session()
    return spared({
      queryKey: [
        instance.id,
        { _id: 'readyFiles', tags: ['Artifacts'] },
        asked,
      ],
      enabled: !!token && asked !== '',
      queryFn: async ({ signal }) => {
        const answer = await listBuildArtifacts({
          client: api,
          body: { build_ids: asked.split(' ') },
          signal,
        })
        return answer.artifacts
      },
    })
  })
  const device = thisDevice()
  return createMemo((shown?: Array<Ready>) => {
    if (ids() === '') return []
    if (shown && !files.isSuccess) return shown
    return readyToInstall(
      apps(),
      good(),
      files.data ?? [],
      device,
      nowSeconds(),
    )
  })
}
