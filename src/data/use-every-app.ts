// Every app a person can see, in one answer that every screen shares.
import { listProjectsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { known } from './answer'
import { cache, scoped, when } from './cache'
import { client } from './client'
import { PAGE, readEveryApp } from './every-app'

/**
 * The question itself. It is asked under one key: never wrap it in `spared`,
 * which would ask for every page a second time. Its key names `listProjects`,
 * so what refreshes or keeps that list reaches it.
 */
export function everyApp() {
  const api = client()
  const asked = listProjectsOptions({
    client: api,
    query: { sort: 'activity', limit: PAGE },
  })
  const { enabled, queryKey } = scoped(asked)
  return {
    enabled,
    queryKey: [...queryKey, 'every'],
    queryFn: ({ signal }: { signal: AbortSignal }) => readEveryApp(api, signal),
  }
}

/**
 * Every app, as `{ projects, total }`. A screen that can do without it reads
 * `data` once `isSuccess` says so: a failure is then `isError`, not a throw.
 */
export function useEveryApp(wanted: () => boolean = () => true) {
  return useQuery(() => when(everyApp(), wanted()))
}

/** The apps, for a screen that draws without them until they are known. */
export function useAppList() {
  const listed = useEveryApp()
  return () => known(listed)?.projects ?? []
}

/**
 * Whether the person sees one app only. It is settled as the page opens and
 * does not change while it is open, so no column comes or goes. A list that
 * did not load says nothing about how many there are.
 */
export function useOneApp() {
  return createMemo(async () => {
    try {
      return (await cache.ensureQueryData(everyApp())).total === 1
    } catch {
      return false
    }
  })
}
