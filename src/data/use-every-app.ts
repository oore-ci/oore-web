// Every app a person can see, in one answer that every screen shares.
import { listProjectsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped, when } from './cache'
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
