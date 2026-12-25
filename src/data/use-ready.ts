// Asking for the files behind Home's "Ready to install".
import type { Build, Project } from '@oore/client/models'
import { createMemo } from 'solid-js'
import { useFilesOfBuilds } from './files-of-builds'
import { thisDevice } from './installs'
import { goodBuilds, readyToInstall, type Ready } from './ready'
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
  const files = useFilesOfBuilds(ids)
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
