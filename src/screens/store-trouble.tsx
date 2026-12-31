// A store that refuses: its one short reason stands on a row, with the one
// button that helps. Its whole answer is a press away.
import type { StoreAppVitals, StoreProblem } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { installsLine, installsOf } from '../data/store-installs'
import { fixOf } from '../data/store-status'
import { Button, Copy, Icon, Row, Sheet, type MenuItem } from '../kit'

/** The button that helps. `onChange` picks another account or app ID. */
export function FixButton(props: {
  problem: StoreProblem | undefined
  onChange?: () => void
}) {
  const fix = createMemo(() => {
    const found = props.problem && fixOf(props.problem)
    return found?.url || props.onChange ? found : undefined
  })
  const act = () => {
    const url = fix()?.url
    if (url) window.open(url, '_blank', 'noopener')
    else props.onChange?.()
  }
  return (
    <Show when={fix()}>
      {(found) => <Button onClick={act}>{found().verb}</Button>}
    </Show>
  )
}

function Details(props: {
  title: string
  problem: StoreProblem | undefined
  onClose: () => void
}) {
  // The words stay while the sheet slides away.
  const shown = createMemo<StoreProblem | undefined>(
    (last) => props.problem ?? last,
  )
  return (
    <Sheet
      open={props.problem !== undefined}
      title={props.title}
      verb="Close"
      reads
      onClose={() => props.onClose()}
      onDone={() => props.onClose()}
    >
      <Show when={shown()}>
        {(problem) => (
          <>
            <Row wrap title={problem().message} />
            <Show when={problem().account}>
              {(account) => (
                <Row
                  wrap
                  title="Account"
                  meta={<Copy value={account()} label="Account" />}
                />
              )}
            </Show>
            <Show when={problem().detail}>
              {(detail) => (
                <Row wrap title="What the store said" meta={detail()} />
              )}
            </Show>
          </>
        )}
      </Show>
    </Sheet>
  )
}

/** The whole answer behind a row, opened from its menu or its button. */
export function useDetails(title: () => string) {
  const [opened, setOpened] = createSignal<StoreProblem>()
  const open = (problem: StoreProblem) => void setOpened(problem)
  return {
    open,
    /** "Details", for the menu of a row that has something to tell. */
    item: (problem: StoreProblem | undefined): Array<MenuItem> =>
      problem ? [{ title: 'Details', onAct: () => open(problem) }] : [],
    Sheet: () => (
      <Details
        title={title()}
        problem={opened()}
        onClose={() => setOpened(undefined)}
      />
    ),
  }
}

/** Google's reports with the installed devices that could not be read. */
export function InstallsTrouble(props: {
  apps: ReadonlyArray<StoreAppVitals>
  onChange?: () => void
}) {
  const details = useDetails(() => 'Installed devices')
  const refused = createMemo(() =>
    props.apps.flatMap((app) => {
      const problem = app.installs?.problem
      const last = installsOf(app)
      return problem
        ? [
            {
              id: app.app_identifier,
              problem,
              last: last && installsLine(last),
            },
          ]
        : []
    }),
  )
  return (
    <>
      <For each={refused()} keyed={(app) => app.id}>
        {(app) => (
          <Row
            wrap
            title={app().problem.message}
            meta={app().last}
            badge={{ is: 'need', text: 'No installs' }}
          >
            <FixButton problem={app().problem} onChange={props.onChange} />
            <Button
              quiet
              label="Details"
              onClick={() => details.open(app().problem)}
            >
              <Icon name="info" />
            </Button>
          </Row>
        )}
      </For>
      <details.Sheet />
    </>
  )
}
