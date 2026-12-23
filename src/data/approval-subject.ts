// What a waiting call is about, said from the thing itself: "Raise 2.4.0
// (141) from 20% to 50%". The daemon's own summary stands wherever the call
// or the thing is not one this knows.
import type { ApprovalRequest, Build, Release } from '@oore/client/models'
import * as v from 'valibot'
import { percent, versionLabel } from './releases'
import { versionOf } from './tester-build'

const RELEASE = /^\/v1\/releases\/([^/?]+)\/(\w+)/

const VERBS = new Map([
  ['approve', 'Approve'],
  ['complete', 'Release to everyone:'],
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

type Asked = Pick<ApprovalRequest, 'path' | 'request_body' | 'summary'>

/** The parts of a call that point at something. */
export function pointsAt(request: Asked) {
  const [, releaseId = '', verb = ''] = RELEASE.exec(request.path) ?? []
  const body = v.safeParse(bodySchema, request.request_body)
  return { ...(body.success ? body.output : NOTHING), releaseId, verb }
}

interface Found {
  release?: Pick<Release, 'rollout_fraction' | 'version_code' | 'version_name'>
  build?: Pick<Build, 'build_number' | 'version_code' | 'version_name'>
  pipeline?: string
  environment?: string
}

/** The call in one line, as exact as what was found allows. */
export function askedFor(request: Asked, found: Found): string {
  const { branch, fraction, verb } = pointsAt(request)
  const { build, environment, pipeline, release } = found
  if (release) {
    const label = versionLabel(release)
    if (verb === 'raise' && fraction > 0) {
      return `Raise ${label} from ${percent(release.rollout_fraction)} to ${percent(fraction)}`
    }
    const say = VERBS.get(verb)
    return say ? `${say} ${label}` : request.summary
  }
  if (build && environment) {
    return `Promote ${versionOf(build)} to ${environment}`
  }
  return pipeline
    ? `Build ${[branch, pipeline].filter(Boolean).join(' with ')}`
    : request.summary
}
