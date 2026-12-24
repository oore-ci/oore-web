// Where an app's logo comes from, in words, and where its picture is.
import type { ProjectLogo, ProjectLogoSource } from '@oore/client/models'

/** The daemon gives a path on itself; a demo gives the picture. */
export const logoAddresses = (
  logos: ReadonlyArray<ProjectLogo>,
  baseUrl: string,
): Map<string, string> =>
  new Map(
    logos.map(({ project_id: id, url }) => [id, new URL(url, baseUrl).href]),
  )

const SAID = {
  custom: 'Uploaded',
  app: 'App icon from the repository',
  repository: 'Picture of the repository',
} satisfies { [Each in ProjectLogoSource]: string }

export const logoSaid = (source: ProjectLogoSource | undefined): string =>
  source ? SAID[source] : 'None found in the repository'

/** The size a picture is drawn at to fit a square of `most`, never enlarged. */
export function fitted(width: number, height: number, most: number) {
  const scale = Math.min(1, most / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}
