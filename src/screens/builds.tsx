// Every build, narrowed by its words, by how it went and by the filter sheet.
import { createMemo, Show } from 'solid-js'
import { openRun } from '../data/find-open'
import { can, isTester } from '../data/permissions'
import { session } from '../data/session'
import { useOneApp } from '../data/use-every-app'
import { ActButton, Page, Views, type Act } from '../kit'
import { BuildList, type BuildFilter } from './build-list'
import { useBuildsFilter } from './builds-filter'
import { useTabParam } from './screen-helpers'

const filters = {
  all: {},
  failed: { status: 'failed,timed_out' },
  mine: { mine: true },
} satisfies Record<string, BuildFilter>

const NOTHING = {
  all: 'No builds yet',
  failed: 'No failed builds',
  mine: 'No builds of yours',
}

const PINNED = { all: undefined, failed: 'Failed builds', mine: 'My builds' }

const SHOWS = ['all', 'failed', 'mine'] as const

export default function Builds() {
  const narrowed = useBuildsFilter()
  const oneApp = useOneApp()
  const tester = () => isTester(session().role)
  const [show, setShow] = useTabParam(SHOWS, 'all', 'show')
  const query = createMemo((): BuildFilter => ({
    // A build that did not finish is nothing to test.
    ...(tester() ? { status: 'succeeded' } : filters[show()]),
    ...narrowed.query(),
  }))
  const run = (): Act | undefined =>
    can(session().role, 'builds:write')
      ? { verb: 'Run build', icon: 'play', onAct: openRun }
      : undefined
  return (
    <Page
      title="Builds"
      meta={narrowed.line()}
      action={run()}
      keeps={
        show() === 'all'
          ? narrowed.keeps()
          : narrowed.keeps(show(), PINNED[show()])
      }
    >
      <BuildList
        filter={query()}
        app={!oneApp()}
        nothing={narrowed.line() ? 'Nothing matches' : NOTHING[show()]}
        words={narrowed.words()}
        onWords={narrowed.look}
        tools={
          <>
            <Show when={!tester()}>
              <Views
                label="Which builds"
                value={show()}
                onChange={setShow}
                options={[
                  { id: 'all', title: 'All' },
                  { id: 'failed', title: 'Failed' },
                  { id: 'mine', title: 'Mine' },
                ]}
              />
            </Show>
            <Show when={narrowed.clear()}>
              {(clear) => <ActButton act={clear()} quiet />}
            </Show>
            <ActButton act={narrowed.act()} />
          </>
        }
      />
      <narrowed.Sheet />
    </Page>
  )
}
