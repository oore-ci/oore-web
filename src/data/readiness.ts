// What a store would say about a submission, asked before it is made: what
// stops it, what it warns about, and where that is fixed.
import type { StoreReadinessItem } from '@oore/client/models'
import {
  getBuildRehearsalOptions,
  getPipelinePublishReadinessOptions,
  getPromotionReadinessOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import type { StateName } from '../kit'
import { optional, when } from './cache'
import { client } from './client'
import { webAddress } from './leaving'
import { joinMeta } from './words'

const LEVEL = {
  block: 'bad',
  warn: 'need',
  ok: 'ok',
} satisfies Record<StoreReadinessItem['level'], StateName>

export interface Finding {
  key: string
  state: StateName
  title: string
  meta: string
  href: string | undefined
}

const ORDER = ['block', 'warn', 'ok']

/** What stops it first, then what it warns about, then what is fine. */
export function findings(
  items: ReadonlyArray<StoreReadinessItem>,
): Array<Finding> {
  return items
    .toSorted((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level))
    .map((item) => ({
      key: `${item.store} ${item.code}`,
      state: LEVEL[item.level],
      title: item.title,
      meta: joinMeta(
        item.store === 'app_store' ? 'App Store' : 'Google Play',
        item.detail,
        item.remembered && 'from its last refusal',
      ),
      href: item.level === 'ok' ? undefined : webAddress(item.console_url),
    }))
}

/** Asked while the promotion is being written, because the store is slow. */
export function usePromotionReadiness(
  asked: () =>
    | { projectId: string; environmentId: string; buildId: string }
    | undefined,
) {
  const found = useQuery(() => {
    const now = asked()
    return when(
      optional(
        getPromotionReadinessOptions({
          client: client(),
          path: {
            project_id: now?.projectId ?? '',
            environment_id: now?.environmentId ?? '',
          },
          query: { build_id: now?.buildId ?? '' },
        }),
      ),
      now !== undefined,
    )
  })
  return {
    /** Nothing until the store has answered. */
    items: () =>
      asked() && found.isSuccess ? (found.data?.items ?? []) : undefined,
    asking: () => asked() !== undefined && found.isPending,
  }
}

export function usePublishReadiness(
  pipelineId: () => string,
  wanted: () => boolean,
) {
  const found = useQuery(() =>
    when(
      optional(
        getPipelinePublishReadinessOptions({
          client: client(),
          path: { pipeline_id: pipelineId() },
        }),
      ),
      wanted(),
    ),
  )
  return () => (found.isSuccess ? (found.data?.items ?? []) : [])
}

export function useRehearsal(buildId: () => string, wanted: () => boolean) {
  const found = useQuery(() =>
    when(
      optional(
        getBuildRehearsalOptions({
          client: client(),
          path: { build_id: buildId() },
        }),
      ),
      wanted(),
    ),
  )
  return () => (found.isSuccess ? (found.data?.checks ?? []) : [])
}
