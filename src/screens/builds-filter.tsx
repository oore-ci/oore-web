// The builds list narrowed by words, app, person or time: one sheet,
// and the line that says what is showing.
import {
  listBuildActorsOptions,
  listPipelinesOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, onFlush, Show } from 'solid-js'
import {
  ANYHOW,
  ANYONE,
  ANYTIME,
  appChoices,
  askedFrom,
  askedLine,
  askedQuery,
  askedWords,
  AS_ASKED,
  EVERY_APP,
  HOW_CHOICES,
  isAsked,
  NOTHING_ASKED,
  personChoices,
  pipelineChoices,
  whenAsked,
  whenChoices,
  type BuildsAsked,
} from '../data/build-filter'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { nowSeconds } from '../data/time'
import { joinMeta } from '../data/words'
import { useAppList } from '../data/use-every-app'
import { Field, Sheet, type Act } from '../kit'
import { useSheetDraft } from './screen-helpers'

const MOST_PEOPLE = 100

interface Draft extends BuildsAsked {
  /** The time picked, by its choice. */
  when: string
}

export function useBuildsFilter() {
  const [search, setSearch] = useSearchParams()
  const narrow = (words: ReturnType<typeof askedWords>) => {
    onFlush(() => setSearch(words))
  }
  const sheet = useSheetDraft<Draft>()
  const names = usePeople()
  const edit = sheet.draft
  const apps = useAppList()
  const started = useQuery(() =>
    when(
      optional(
        listBuildActorsOptions({
          client: client(),
          query: { limit: MOST_PEOPLE },
        }),
      ),
      sheet.isOpen(),
    ),
  )
  // The pipelines of the app in the sheet, or of the one in the address.
  const appOf = createMemo(() => edit()?.app ?? askedFrom(search).app)
  const listedPipelines = useQuery(() =>
    when(
      optional(
        listPipelinesOptions({
          client: client(),
          path: { project_id: appOf() },
        }),
      ),
      appOf() !== '',
    ),
  )
  const pipelines = () =>
    (appOf() && listedPipelines.isSuccess ? listedPipelines.data : undefined)
      ?.pipelines ?? []
  const lanes = createMemo(() => pipelineChoices(pipelines()))
  // The selects keep their lists while the other fields are typed in.
  const choices = createMemo(() => appChoices(apps()))
  const people = createMemo(() =>
    personChoices(
      (started.isSuccess ? started.data : undefined)?.actors ?? [],
      askedFrom(search).by,
      names.named,
    ),
  )
  const asked = createMemo(() => askedFrom(search))
  const times = createMemo(() => whenChoices(asked(), nowSeconds()))
  const apply = () => {
    const now = edit()
    sheet.closeAnd(() => {
      if (!now) return
      narrow(
        askedWords({ ...now, ...whenAsked(now.when, asked(), nowSeconds()) }),
      )
    })
  }

  /** The words have a box of their own over the list. */
  const besides = () => ({ ...asked(), q: '' })
  const line = () =>
    askedLine(besides(), apps(), pipelines(), nowSeconds(), names.named)
  /** The list as it is now, for a pin. */
  const place = (show?: string, called?: string) => {
    const words = new URLSearchParams(show ? { show } : {})
    for (const [word, value] of Object.entries(askedWords(asked()))) {
      if (value) words.set(word, value)
    }
    return {
      title: joinMeta(called, line() ?? asked().q),
      href: `${links.builds()}?${words}`,
    }
  }

  return {
    /** What the daemon is asked on top of the tab's own filter. */
    query: () => askedQuery(asked()),
    line,
    words: () => asked().q,
    look: (q: string) => narrow(askedWords({ ...asked(), q })),
    act: (): Act => ({
      verb: 'Filters',
      icon: 'filter',
      onAct: () => {
        sheet.open({
          ...asked(),
          when: asked().from || asked().to ? AS_ASKED : ANYTIME,
        })
      },
    }),
    keeps: (show?: string, called?: string) =>
      show || isAsked(asked()) ? place(show, called) : undefined,
    /** Every build again, while the sheet narrows them. */
    clear: (): Act | undefined =>
      isAsked(besides())
        ? {
            verb: 'Clear filters',
            icon: 'close',
            bare: true,
            onAct: () => narrow(askedWords({ ...NOTHING_ASKED, q: asked().q })),
          }
        : undefined,
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title="Filter builds"
        verb="Show"
        onClose={sheet.close}
        onDone={apply}
      >
        <Field
          kind="select"
          label="App"
          value={edit()?.app || EVERY_APP}
          options={choices()}
          onChange={(app) =>
            sheet.patch({ app: app === EVERY_APP ? '' : app, pipeline: '' })
          }
        />
        <Show when={edit()?.app}>
          <Field
            kind="select"
            label="Pipeline"
            value={edit()?.pipeline || EVERY_APP}
            options={lanes()}
            onChange={(id) =>
              sheet.patch({ pipeline: id === EVERY_APP ? '' : id })
            }
          />
        </Show>
        <Field
          kind="code"
          label="Branch"
          value={edit()?.branch ?? ''}
          onChange={(branch) => sheet.patch({ branch })}
        />
        <Field
          kind="select"
          label="Started by"
          value={edit()?.by || ANYONE}
          options={people()}
          onChange={(by) => sheet.patch({ by: by === ANYONE ? '' : by })}
        />
        <Field
          kind="select"
          label="Started from"
          value={edit()?.how || ANYHOW}
          options={HOW_CHOICES}
          onChange={(how) => sheet.patch({ how: how === ANYHOW ? '' : how })}
        />
        <Field
          kind="select"
          label="When"
          value={edit()?.when ?? ANYTIME}
          options={times()}
          onChange={(id) => sheet.patch({ when: id })}
        />
      </Sheet>
    ),
  }
}
