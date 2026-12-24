// What Home offers a phone, for a person with an app or a few: each app's
// newest good build that installs. A file is judged by `installs.ts` alone.
import type { Artifact, Build } from '@oore/client/models'
import { installFor, installs, installsOn, type Device } from './installs'

/** Builds looked through: an app often builds each platform on its own. */
const LOOKED = 6
const KINDS = ['apk', 'ipa']

export interface Ready {
  key: string
  build: Build
  /** What the button installs, or what the code on a desk leads to. */
  file: Artifact
  /** "Android · iOS" */
  on: string
}

/** The good builds that are worth asking for their files. */
export function goodBuilds(
  apps: ReadonlyArray<{ id: string }>,
  builds: ReadonlyArray<Build>,
): Array<Build> {
  return apps.flatMap(({ id }) =>
    builds
      .filter((each) => each.project_id === id && each.status === 'succeeded')
      .slice(0, LOOKED),
  )
}

/**
 * A row an app. On a phone it is the newest build that phone installs;
 * elsewhere the newest for each kind of phone, which is one row unless the
 * app builds them apart.
 */
export function readyToInstall(
  apps: ReadonlyArray<{ id: string }>,
  good: ReadonlyArray<Build>,
  files: ReadonlyArray<Artifact>,
  device: Device,
  now: number,
): Array<Ready> {
  return apps.flatMap(({ id }) => {
    const own = good
      .filter((build) => build.project_id === id)
      .map((build) => ({
        build,
        files: files.filter((file) => file.build_id === build.id),
      }))
    const row = (build: Build, file: Artifact, on: string): Ready => ({
      key: build.id,
      build,
      file,
      on,
    })
    for (const each of own) {
      const file = installFor(each.files, device, now)
      if (file) return [row(each.build, file, installsOn([file], now))]
    }
    const found = new Map<Build, Array<Artifact>>()
    for (const kind of KINDS) {
      for (const each of own) {
        const file = each.files.find(
          (one) => one.artifact_type === kind && installs(one, now),
        )
        if (!file) continue
        found.set(each.build, [...(found.get(each.build) ?? []), file])
        break
      }
    }
    return [...found].map(([build, its]) =>
      row(build, its[0], installsOn(its, now)),
    )
  })
}
