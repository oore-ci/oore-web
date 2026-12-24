// What a waiting call is about, said from the thing itself: "Raise
// FlutterShop 2.4.0 to 50%". The daemon's own summary stands wherever the call
// or the thing is not one this knows.
import type { ApprovalRequest, Build, Release } from '@oore/client/models'
import * as v from 'valibot'
import { nameOf, percent } from './releases'

const RELEASE = /^\/v1\/releases\/([^/?]+)\/(\w+)/

const VERBS = new Map([
  ['approve', 'Approve'],
  ['halt', 'Halt'],
  ['pause', 'Pause'],
  ['raise', 'Raise'],
  ['resume', 'Resume'],
])

const text = v.optional(v.fallback(v.string(), ''), '')
const bodySchema = v.object({
  branch: text,
  build_id: text,
  environment_id: text,
  fraction: v.optional(v.fallback(v.number(), 0), 0),
  pipeline_id: text,
  reason: text,
})
const NOTHING = v.parse(bodySchema, {})

type Asked = Pick<
  ApprovalRequest,
  'path' | 'project_name' | 'request_body' | 'summary'
>

/** The parts of a call that point at something. */
export function pointsAt(request: Asked) {
  const [, releaseId = '', verb = ''] = RELEASE.exec(request.path) ?? []
  const body = v.safeParse(bodySchema, request.request_body)
  return { ...(body.success ? body.output : NOTHING), releaseId, verb }
}

interface Found {
  release?: Pick<Release, 'project_name' | 'version_code' | 'version_name'>
  build?: Pick<Build, 'build_number' | 'version_name'>
  pipeline?: string
  environment?: string
}

/** The call in one line, as exact as what was found allows. */
export function askedFor(request: Asked, found: Found): string {
  const { branch, fraction, verb } = pointsAt(request)
  const { build, environment, pipeline, release } = found
  const app = request.project_name
  if (release) {
    const name = nameOf({
      ...release,
      project_name: release.project_name ?? app,
    })
    if (verb === 'complete') return `Raise ${name} to 100%`
    if (verb === 'raise' && fraction > 0) {
      return `Raise ${name} to ${percent(fraction)}`
    }
    const say = VERBS.get(verb)
    return say ? `${say} ${name}` : request.summary
  }
  const words = (...parts: Array<string | null | undefined | false>) =>
    parts.filter(Boolean).join(' ')
  if (build && environment) {
    const version = build.version_name ?? `#${build.build_number}`
    return words('Promote', app, version, 'to', environment)
  }
  return pipeline
    ? words(
        'Build',
        app,
        branch && (app ? `from ${branch}` : branch),
        'with',
        pipeline,
      )
    : request.summary
}

/** The same for a list, from the releases that are at hand. */
export function askedOf(
  request: Asked,
  releases: ReadonlyArray<Release>,
): string {
  const {
    build_id: buildId,
    environment_id: stepId,
    releaseId,
  } = pointsAt(request)
  const sent = releases.find((r) => buildId && r.build_id === buildId)
  return askedFor(request, {
    release: releases.find((r) => r.id === releaseId),
    build: sent && {
      build_number: sent.build_number ?? 0,
      version_name: sent.version_name,
    },
    environment:
      releases.find((r) => stepId && r.environment_id === stepId)
        ?.environment_name ?? undefined,
  })
}
