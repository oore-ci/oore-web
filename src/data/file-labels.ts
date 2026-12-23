// What a file that phones install is called: by the phones it is for. Which
// file installs where is decided in `installs.ts` and not here.
import type { Artifact } from '@oore/client/models'

type Named = Pick<Artifact, 'artifact_type' | 'name'>

/** Split builds name the processor in the file's name; newest phones first. */
const PROCESSORS = [
  ['arm64-v8a', 'most phones'],
  ['armeabi-v7a', 'older phones'],
  ['x86_64', 'emulators'],
  ['x86', 'old emulators'],
] as const

function processorOf(file: Named): string | undefined {
  return PROCESSORS.find(([name]) => file.name.includes(name))?.[1]
}

/** Android first, what fits most phones on top; the rest as they came. */
export function byPhones<File extends Named>(
  files: ReadonlyArray<File>,
): Array<File> {
  const turn = (file: Named) =>
    file.artifact_type === 'apk'
      ? PROCESSORS.findIndex(([name]) => file.name.includes(name))
      : PROCESSORS.length
  return files.toSorted((one, other) => turn(one) - turn(other))
}

/**
 * "Android", or "Android, most phones" beside files for other phones. `all`
 * are the files it is listed with.
 */
export function fileLabel(file: Named, all: ReadonlyArray<Named>): string {
  if (file.artifact_type === 'ipa') return 'iPhone'
  if (file.artifact_type !== 'apk') return file.name
  const several = all.filter((each) => each.artifact_type === 'apk').length > 1
  const phones = several ? processorOf(file) : undefined
  return phones ? `Android, ${phones}` : 'Android'
}
