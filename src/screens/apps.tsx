// Every app, the followed ones first and then the one built last.
import { useNavigate, useSearchParams } from '@solidjs/router'
import { listBuildsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, onFlush, Show, untrack } from 'solid-js'
import { appLines } from '../data/apps'
import { askedToAdd } from '../data/add-app'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { session } from '../data/session'
import { asOne } from '../data/as-one'
import { useAddSampleApp, useAddsFromFolder } from '../data/use-add-app'
import { homeQueries } from '../data/use-needs'
import { Empty, Page, useOverlays, type Act, type MenuItem } from '../kit'
import { AddApp } from './add-app'
import { AppRows } from './app-rows'
import { useActionRunner, useAskedToAdd } from './screen-helpers'

/** Enough for a strip of every app that builds now and then. */
const KNOWN = 200

export default function Apps() {
  const { insights, projects } = homeQueries(false)
  const known = useQuery(() =>
    optional(listBuildsOptions({ client: client(), query: { limit: KNOWN } })),
  )
  // The strips join the table when they land; it does not wait for them.
  const runs = createMemo(() =>
    known.isSuccess ? [...(asOne(known)?.builds ?? [])] : [],
  )
  const apps = createMemo(() => {
    const every = asOne(projects)?.projects ?? []
    const ended = asOne(insights)?.projects ?? []
    const built = runs()
    return untrack(() => appLines(every, ended, built))
  })
  // `oore setup` ends on this page with the app's folder ready to add.
  const [search, setSearch] = useSearchParams()
  const asked = createMemo(() => askedToAdd(search))
  const [adding, setAdding] = createSignal(() => asked() !== undefined)
  const close = () => {
    onFlush(() => setAdding(false))
    if (asked() !== undefined) {
      setSearch({ openCreate: undefined, repo: undefined }, { replace: true })
    }
  }
  const navigate = useNavigate()
  const runner = useActionRunner()
  const folder = useAddsFromFolder()
  const overlays = useOverlays()
  const sample = useAddSampleApp()
  const writes = () => can(session().role, 'projects:write')
  useAskedToAdd(() => setAdding(writes()))
  const add = (): Act | undefined =>
    writes()
      ? {
          verb: 'Add app',
          icon: 'plus',
          onAct: () => setAdding(true),
        }
      : undefined
  const trySample = () =>
    runner
      .run(() => sample.mutate(), {
        failed: 'Could not add the sample app',
      })
      .then((made) => {
        if (made) navigate(links.app(made.project.id))
      })
  // A sample only exists where Oore builds from folders on its own Mac.
  const menu = (): Array<MenuItem> =>
    writes() && folder()
      ? [
          {
            title: 'Add a sample app',
            onAct: () => {
              if (sample.isPending) return
              // Flutter takes a while to write it, and the menu is gone.
              overlays.notify('Creating the sample app')
              void trySample()
            },
          },
        ]
      : []
  return (
    <Page title="Apps" action={add()} menu={menu()}>
      <Show
        when={apps().length > 0}
        fallback={
          <Empty
            title="No apps yet"
            action={
              writes() && folder()
                ? {
                    verb: 'Try a sample app',
                    pending: sample.isPending,
                    onAct: () => void trySample(),
                  }
                : undefined
            }
          />
        }
      >
        <AppRows apps={apps()} builds={runs()} total={projects.data?.total} />
      </Show>
      <AddApp open={adding()} path={asked()} onClose={close} />
    </Page>
  )
}
