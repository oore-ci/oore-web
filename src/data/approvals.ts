// A call an agent made with a token that asks a person first: who asks,
// where it stands, and what it would send.
import type {
  ApprovalRequest,
  ApprovalRequestStatus,
} from '@oore/client/models'
import * as v from 'valibot'
import { ago, span } from './time'
import { abilityTitle } from './tokens'

const STATUS = {
  pending: 'Waiting',
  running: 'Running',
  approved: 'Approved',
  failed: 'Failed',
  denied: 'Denied',
  expired: 'Expired',
} satisfies Record<ApprovalRequestStatus, string>

export function statusLabel(request: Pick<ApprovalRequest, 'status'>): string {
  return STATUS[request.status]
}

export function abilityLabel(
  request: Pick<ApprovalRequest, 'ability'>,
): string {
  return abilityTitle(request.ability)
}

/** Whether the call it held ran and answered with success. */
export function ran(request: Pick<ApprovalRequest, 'result'>): boolean {
  const status = request.result?.status ?? 0
  return status >= 200 && status < 300
}

export function isWaiting(request: Pick<ApprovalRequest, 'status'>): boolean {
  return request.status === 'pending'
}

/** How a list draws it: waiting on you, running, done, failed, or dropped. */
export function approvalState(
  request: Pick<ApprovalRequest, 'result' | 'status'>,
): 'bad' | 'need' | 'ok' | 'run' | 'skip' {
  switch (request.status) {
    case 'pending':
      return 'need'
    case 'running':
      return 'run'
    case 'approved':
      return request.result && !ran(request) ? 'bad' : 'ok'
    case 'failed':
      return 'bad'
    default:
      return 'skip'
  }
}

/** The token that asks and the app it asks about. */
export function asker(
  request: Pick<ApprovalRequest, 'project_name' | 'token_name'>,
): string {
  return [request.token_name, request.project_name].filter(Boolean).join(' · ')
}

/** Who settled it and when, or how long it still waits. */
export function settled(request: ApprovalRequest, nowSeconds: number): string {
  if (isWaiting(request)) {
    const left = request.expires_at - nowSeconds
    return left > 0 ? `Expires in ${span(left)}` : 'Expires any moment'
  }
  const when = ago(nowSeconds - (request.decided_at ?? request.expires_at))
  return request.decided_by_email
    ? `by ${request.decided_by_email} ${when}`
    : when
}

/** What happened to it and when: "Denied by dana@example.com 2h ago". */
export function decided(request: ApprovalRequest, nowSeconds: number): string {
  return isWaiting(request)
    ? settled(request, nowSeconds)
    : `${statusLabel(request)} ${settled(request, nowSeconds)}`
}

function lines(json: string): Array<{ n: number; text: string }> {
  return json.split('\n').map((text, index) => ({ n: index + 1, text }))
}

/** What the call would send, as the lines of a log. */
export function sends(request: Pick<ApprovalRequest, 'request_body'>) {
  const body = request.request_body
  return body === null || body === undefined
    ? []
    : lines(JSON.stringify(body, null, 2))
}

const plainValue = v.union([v.string(), v.number(), v.boolean()])
const sentSchema = v.record(v.string(), v.unknown())

const said = (key: string) => key.replaceAll('_', ' ')

/** What the call would send in a line: "fraction 0.5 · reason Steady". */
export function sendsLine(request: Pick<ApprovalRequest, 'request_body'>) {
  const body = v.safeParse(sentSchema, request.request_body)
  if (!body.success) return undefined
  const parts = Object.entries(body.output).flatMap(([key, value]) => {
    const one = v.safeParse(plainValue, value)
    return one.success ? [`${said(key)} ${one.output}`] : []
  })
  return parts.length > 0 ? parts.join(' · ') : undefined
}

/** Who answers for the call, and how long there is to decide. */
export function askedBy(request: ApprovalRequest, nowSeconds: number): string {
  return `${request.requested_by_email} · ${settled(request, nowSeconds)}`
}

/** The call itself, the way a log quotes it. */
export function callLine(
  request: Pick<ApprovalRequest, 'method' | 'path' | 'request_body'>,
): string {
  const sent = sendsLine(request)
  return [`${request.method} ${request.path}`, sent].filter(Boolean).join('\n')
}

/** What the call answered once it ran, as the lines of a log. */
export function answered(request: Pick<ApprovalRequest, 'result'>) {
  const body = request.result?.body
  return body === null || body === undefined
    ? []
    : lines(JSON.stringify(body, null, 2))
}
