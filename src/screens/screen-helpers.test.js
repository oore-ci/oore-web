import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { createRoot, createSignal, flush } from 'solid-js'
import {
  offered,
  usePagedList,
  useSheetDraft,
  useUnsavedDraft,
} from './reactive-hooks'

test('useUnsavedDraft preserves multiple synchronous field updates before flush', () => {
  const { setBaseline, draft, dispose } = createRoot((end) => {
    const [baseline, setBaseline] = createSignal({
      name: 'Ada',
      role: 'viewer',
    })
    const draft = useUnsavedDraft(baseline)
    return { setBaseline, draft, dispose: end }
  })

  try {
    // Both setters execute synchronously in the same Solid 2.0 frame.
    draft.set('name')('Grace')
    draft.set('role')('owner')
    flush()

    assert.deepEqual(draft.now(), { name: 'Grace', role: 'owner' })

    // Updating baseline does not clobber unsaved edits until discard().
    setBaseline({ name: 'Lin', role: 'admin' })
    flush()
    assert.deepEqual(draft.now(), { name: 'Grace', role: 'owner' })

    draft.discard()
    flush()
    assert.deepEqual(draft.now(), { name: 'Lin', role: 'admin' })
  } finally {
    dispose()
  }
})

test('a field nobody touched follows what a colleague saves', () => {
  const { setBaseline, draft, dispose } = createRoot((end) => {
    const [baseline, setBaseline] = createSignal({ name: 'Shop', branch: '' })
    return { setBaseline, draft: useUnsavedDraft(baseline), dispose: end }
  })
  try {
    draft.set('branch')('main')
    flush()
    setBaseline({ name: 'Flower shop', branch: '' })
    flush()
    assert.deepEqual(draft.now(), { name: 'Flower shop', branch: 'main' })
  } finally {
    dispose()
  }
})

test('a field typed back to what it was follows again', () => {
  const { setBaseline, draft, dispose } = createRoot((end) => {
    const [baseline, setBaseline] = createSignal({ name: 'Shop', branch: 'a' })
    return { setBaseline, draft: useUnsavedDraft(baseline), dispose: end }
  })
  try {
    draft.set('branch')('b')
    draft.set('branch')('a')
    flush()
    setBaseline({ name: 'Shop', branch: 'theirs' })
    flush()
    assert.deepEqual(draft.now(), { name: 'Shop', branch: 'theirs' })
  } finally {
    dispose()
  }
})

test('a choice turned on and off again follows again', () => {
  const { setBaseline, draft, dispose } = createRoot((end) => {
    const [baseline, setBaseline] = createSignal({ events: ['push'] })
    return { setBaseline, draft: useUnsavedDraft(baseline), dispose: end }
  })
  try {
    draft.set('events')(['push', 'tag'])
    draft.set('events')(['push'])
    flush()
    setBaseline({ events: ['push', 'pull_request'] })
    flush()
    assert.deepEqual(draft.now(), { events: ['push', 'pull_request'] })
  } finally {
    dispose()
  }
})

test('a typed key stays with the provider it was typed for', () => {
  const { setBaseline, draft, dispose } = createRoot((end) => {
    const [baseline, setBaseline] = createSignal({
      provider: 'anthropic',
      key: '',
      mcp: false,
    })
    const draft = useUnsavedDraft(baseline, ['provider', 'key'])
    return { setBaseline, draft, dispose: end }
  })
  try {
    draft.set('key')('mine')
    flush()
    setBaseline({ provider: 'openai', key: '', mcp: true })
    flush()
    assert.deepEqual(draft.now(), {
      provider: 'anthropic',
      key: 'mine',
      mcp: true,
    })
  } finally {
    dispose()
  }
})

test('useSheetDraft resets mutations on open, accumulates synchronous fields, and formats errors', () => {
  let resetsA = 0
  let resetsB = 0
  const { sheet, dispose } = createRoot((end) => {
    const sheet = useSheetDraft(
      { reset: () => (resetsA += 1) },
      { reset: () => (resetsB += 1) },
    )
    return { sheet, dispose: end }
  })

  try {
    assert.equal(sheet.isOpen(), false)
    sheet.refuse('host', 'Previous warning')
    sheet.open({ host: '', port: 80 })
    flush()

    assert.equal(resetsA, 1)
    assert.equal(resetsB, 1)
    assert.equal(sheet.isOpen(), true)
    assert.equal(sheet.wrong('host'), undefined)

    sheet.field('host')('gitlab.team')
    sheet.field('port')(443)
    flush()
    assert.deepEqual(sheet.draft(), { host: 'gitlab.team', port: 443 })

    sheet.refuse('host', 'Host is required')
    flush()
    assert.equal(sheet.wrong('host'), 'Host is required')

    sheet.patch({ host: 'git.team' })
    flush()
    assert.equal(sheet.wrong('host'), undefined)
    assert.equal(
      sheet.error(
        { isError: true, error: new Error('Server boom') },
        'Fallback',
      ),
      'Fallback',
    )
    assert.equal(
      sheet.error(
        { isError: true, error: { error: 'Daemon refused' } },
        'Fallback',
      ),
      'Daemon refused',
    )

    sheet.close()
    flush()
    assert.equal(sheet.isOpen(), false)
    // It is still there while the sheet slides out.
    assert.deepEqual(sheet.draft(), { host: 'git.team', port: 443 })
  } finally {
    dispose()
  }
})

test('useSheetDraft.submit closes and runs after on success, and stays open on failure', async () => {
  const { sheet, dispose } = createRoot((end) => {
    const sheet = useSheetDraft()
    return { sheet, dispose: end }
  })

  try {
    sheet.open({ name: 'Alpha' })
    flush()
    let received
    const failed = await sheet.submit(
      async () => {
        throw new Error('refused')
      },
      (result) => {
        received = result
      },
    )
    flush()
    assert.equal(failed, false)
    assert.equal(sheet.isOpen(), true)
    assert.equal(received, undefined)

    const saved = await sheet.submit(
      async () => 'done',
      (result) => {
        received = result
      },
    )
    flush()
    assert.equal(saved, true)
    assert.equal(sheet.isOpen(), false)
    assert.equal(received, 'done')
  } finally {
    dispose()
  }
})

test('usePagedList increments and resets when resetKey changes', () => {
  const { setFilter, paged, dispose } = createRoot((end) => {
    const [filter, setFilter] = createSignal('all')
    const paged = usePagedList(filter)
    return { setFilter, paged, dispose: end }
  })

  try {
    assert.equal(paged.pages(), 1)
    paged.more()
    flush()
    assert.equal(paged.pages(), 2)

    paged.more()
    flush()
    assert.equal(paged.pages(), 3)

    setFilter('failed')
    flush()
    assert.equal(paged.pages(), 1)
  } finally {
    dispose()
  }
})

test('an address that asks for a tab the page has not got opens the first', () => {
  const tabs = [{ id: 'overview' }, { id: 'builds' }]
  assert.equal(offered(tabs, 'builds'), 'builds')
  assert.equal(offered(tabs, 'settings'), 'overview')
})
