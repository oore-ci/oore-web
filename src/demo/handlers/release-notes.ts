import { demoApi } from './api'
import { HttpResponse } from 'msw'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import * as z from 'zod'
import { ago } from '../seed'
import { demoDelay, demoError, parseBody, projectOnly } from './helpers'

import type { Build, VersionReleaseNotes } from '@oore/client/models'

const notesSchema = z.object({
  text: z.string().max(4000),
  locales: z
    .array(z.object({ locale: z.string(), text: z.string() }))
    .optional(),
})

const notFound = (version: string) =>
  demoError(`No release notes for ${version} yet`, 'not_found', 404)

/** The notes every build of `build`'s app version shares. */
export function demoNotesForBuild(build: Build): VersionReleaseNotes | null {
  if (!build.version_name) return null
  return (
    demoState.releaseNotes.find(
      (notes) =>
        notes.project_id === build.project_id &&
        notes.version_name === build.version_name,
    ) ?? null
  )
}

export const releaseNotesHandlers = [
  demoApi.getReleaseNotes(async ({ params, request }) => {
    await demoDelay(120)
    const projectId = String(params.project_id)
    const versionName = String(params.version_name)
    const persona = getDemoPersonaFromRequest(request)
    if (!getDemoProjectRole(persona, projectId)) return notFound(versionName)
    const notes = demoState.releaseNotes.find(
      (entry) =>
        entry.project_id === projectId && entry.version_name === versionName,
    )
    return notes ? HttpResponse.json(notes) : notFound(versionName)
  }),

  demoApi.updateReleaseNotes(
    projectOnly('builds:write', 250, async ({ params, request }, projectId) => {
      const version = String(params.version_name)
      const body = await parseBody(request, notesSchema)
      const saved: VersionReleaseNotes = {
        project_id: projectId,
        version_name: version,
        text: body.text,
        locales: body.locales ?? [],
        source: 'manual',
        updated_at: ago(0),
        updated_by: getDemoPersonaFromRequest(request).email,
      }
      demoState.releaseNotes = [
        saved,
        ...demoState.releaseNotes.filter(
          (entry) =>
            entry.project_id !== projectId || entry.version_name !== version,
        ),
      ]
      return HttpResponse.json(saved)
    }),
  ),

  demoApi.draftReleaseNotes(
    projectOnly('builds:write', 700, () =>
      HttpResponse.json({
        since_version: '2.4.0',
        text: '• Order tracking map\n• Product images load without a connection\n• Fixes a crash when the cart is empty',
      }),
    ),
  ),
]
