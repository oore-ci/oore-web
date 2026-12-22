import { expect, test } from 'bun:test'
import { QueryClient } from '@tanstack/solid-query'
import { neverHold } from './never-hold'

test('only the first answer is waited for; asking again keeps the old one', async () => {
  const cache = new QueryClient()
  neverHold(cache.getQueryCache())
  const queryKey = ['builds']
  const first = cache.fetchQuery({ queryKey, queryFn: async () => 'one' })
  const query = cache.getQueryCache().find({ queryKey })
  expect(query.promise).toBeInstanceOf(Promise)
  expect(await first).toBe('one')

  const again = cache.fetchQuery({ queryKey, queryFn: async () => 'two' })
  expect(query.state.fetchStatus).toBe('fetching')
  expect(query.promise).toBeUndefined()
  expect(query.state.data).toBe('one')
  expect(await again).toBe('two')
  expect(query.state.data).toBe('two')
})
