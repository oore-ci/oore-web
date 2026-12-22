// The builds list narrowed by words, app, person or time: one sheet,
// and the line that says what is showing.
import {
  listBuildActorsOptions,
  listPipelinesOptions,
  listProjectsOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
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
import { nowSeconds } from '../data/time'
import { Field, Sheet, type Act, type MenuItem, type Picked } from '../kit'
import { pinItem, useSheetDraft } from './screen-helpers'

const MOST_APPS = 100
const MOST_PEOPLE = 100

interface Draft extends BuildsAsked {
  /** The time picked, by its choice. */
  when: string
}

export function useBuildsFilter() {
  const [search, setSearch] = useSearchParams()
  const sheet = useSheetDraft<Draft>()
  const edit = sheet.draft
  const listed = useQuery(() =>
    optional(
      listProjectsOptions({ client: client(), query: { limit: MOST_APPS } }),
    ),
  )
  const apps = () =>
    (listed.isSuccess ? listed.data : undefined)?.projects ?? []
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
    ),
  )
  const asked = createMemo(() => askedFrom(search))
  const times = createMemo(() => whenChoices(asked(), nowSeconds()))
  const apply = () => {
    const now = edit()
    sheet.closeAnd(() => {
      if (!now) return
      setSearch(
        askedWords({ ...now, ...whenAsked(now.when, asked(), nowSeconds()) }),
      )
    })
  }

  const line = () => askedLine(asked(), apps(), pipelines(), nowSeconds())
  /** The list as it is now, for the top bar. */
  const place = () => {
    const words = new URLSearchParams()
    for (const [word, value] of Object.entries(askedWords(asked()))) {
      if (value) words.set(word, value)
    }
    return { title: line() ?? 'Builds', href: `${links.builds()}?${words}` }
  }

  return {
    /** What the daemon is asked on top of the tab's own filter. */
    query: () => askedQuery(asked()),
    line,
    /** The app stands in the head of the page; the rest is in the sheet. */
    picks: (): Array<Picked> =>
      apps().length > 1
        ? [
            {
              label: 'App',
              value: asked().app || EVERY_APP,
              options: choices(),
              onChange: (app) => {
                setSearch(
                  askedWords({
                    ...asked(),
                    app: app === EVERY_APP ? '' : app,
                    pipeline: '',
                  }),
                )
              },
            },
          ]
        : [],
    act: (): Act => ({
      verb: 'Filter',
      plain: true,
      onAct: () => {
        sheet.open({
          ...asked(),
          when: asked().from || asked().to ? AS_ASKED : ANYTIME,
        })
      },
    }),
    menu: (): Array<MenuItem> =>
      isAsked(asked())
        ? [
            pinItem(place()),
            {
              title: 'Clear filter',
              onAct: () => {
                setSearch(askedWords(NOTHING_ASKED))
              },
            },
          ]
        : [],
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title="Filter builds"
        verb="Show"
        onClose={sheet.close}
        onDone={apply}
      >
        <Field
          kind="text"
          label="Words"
          placeholder="Number, branch or commit"
          value={edit()?.q ?? ''}
          onChange={(q) => sheet.patch({ q })}
        />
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
