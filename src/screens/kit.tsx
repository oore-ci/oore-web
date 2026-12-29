// Every kit part on one screen, in the real shell.
import { listBuildsOptions } from '@oore/client/solid-query'
import type { Build } from '@oore/client/models'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, createStore, Show, snapshot } from 'solid-js'
import { buildState, ranText } from '../data/builds'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import {
  Bad,
  Command,
  Copy,
  Empty,
  Field,
  Log,
  Meter,
  Mono,
  Page,
  Row,
  Section,
  Sheet,
  Steps,
  Strip,
  Table,
  Tabs,
  useOverlays,
  type Column,
} from '../kit'
import {
  sampleLines,
  sampleMarks,
  sampleSteps,
  sampleValues,
} from './kit-sample'

const buildColumns: [Column<Build>, ...Array<Column<Build>>] = [
  {
    title: 'Build',
    grow: 2,
    cell: (build) =>
      `#${build.build_number} ${build.commit_title ?? build.trigger_type}`,
  },
  { title: 'Branch', cell: (build) => <Mono>{build.branch}</Mono> },
  { title: 'By', cell: (build) => build.commit_author ?? build.trigger_actor },
  {
    title: 'Took',
    fit: true,
    keep: true,
    cell: ranText,
  },
]

function Rows() {
  const overlays = useOverlays()
  const builds = useQuery(() =>
    scoped(listBuildsOptions({ client: client(), query: { limit: 5 } })),
  )
  return (
    <>
      <Section title="Row" count={6}>
        <Row
          state="bad"
          title="Failed"
          meta={<Bad>Build Android · exit 1</Bad>}
        >
          5m
        </Row>
        <Row state="need" title="Needs you" meta="iOS Release · #144">
          4m
        </Row>
        <Row state="run" title="Running" meta="Test · 1m 37s" />
        <Row state="wait" title="Queued" meta="Behind #143" />
        <Row state="ok" title="Succeeded" meta="3m 07s" />
        <Row state="skip" title="Skipped" meta="Publish to Play" />
      </Section>
      <Show when={builds.data?.builds.length}>
        <Section
          title="Table"
          count={builds.data?.total}
          aside="Latest builds of this Oore"
        >
          <Table
            label="Latest builds"
            columns={buildColumns}
            items={builds.data?.builds ?? []}
            id={(build) => build.id}
            state={(build) => buildState(build.status)}
            menu={(build) => [
              {
                title: 'Copy build id',
                onAct: () => overlays.notify(`${build.id} copied`),
              },
            ]}
          />
        </Section>
      </Show>
      <Section title="Values">
        <Row title="Mono" meta="Identifiers, paths, versions">
          <Mono>3f9c2ab</Mono>
        </Row>
        <Row title="Copy" meta="A value people paste elsewhere">
          <Copy label="Token" value="oore_rt_4f1e…c2ab" />
        </Row>
        <Row title="Copy, a command">
          <Copy label="Command" lang="sh" value="oore setup token" />
        </Row>
        <Command
          label="Command"
          lang="sh"
          value="curl -fsSL https://oore.build/install | OORE_CHANNEL=alpha bash"
        />
      </Section>
    </>
  )
}

const initial = {
  name: 'FlutterShop',
  branch: 'main',
  token: '',
  days: 30,
  provider: 'local',
  auto: true,
  keep: ['succeeded'],
}

type Draft = typeof initial

const draftKeys = [
  'name',
  'branch',
  'token',
  'days',
  'provider',
  'auto',
  'keep',
] as const satisfies ReadonlyArray<keyof Draft>

const providers = [
  { id: 'local', title: 'Local filesystem' },
  { id: 's3', title: 'Amazon S3' },
  { id: 'r2', title: 'Cloudflare R2' },
]

const outcomes = [
  { id: 'succeeded', title: 'Succeeded' },
  { id: 'failed', title: 'Failed' },
  { id: 'canceled', title: 'Canceled' },
]

function Fields(props: {
  draft: Draft
  set: <Key extends keyof Draft>(key: Key, value: Draft[Key]) => void
}) {
  return (
    <Section title="Field" count={7} aside="Seven of eleven kinds">
      <Field
        kind="text"
        label="Name"
        value={props.draft.name}
        error={props.draft.name ? undefined : 'A name is required'}
        onChange={(value) => props.set('name', value)}
      />
      <Field
        kind="code"
        label="Branch"
        value={props.draft.branch}
        onChange={(value) => props.set('branch', value)}
      />
      <Field
        kind="secret"
        label="Upload token"
        stored
        value={props.draft.token}
        onChange={(value) => props.set('token', value)}
      />
      <Field
        kind="number"
        label="Delete builds older than"
        unit="days"
        value={props.draft.days}
        onChange={(value) => props.set('days', value)}
      />
      <Field
        kind="select"
        label="Provider"
        options={providers}
        value={props.draft.provider}
        onChange={(value) => props.set('provider', value)}
      />
      <Field
        kind="toggle"
        label="Clean up automatically"
        value={props.draft.auto}
        onChange={(value) => props.set('auto', value)}
      />
      <Field
        kind="checks"
        label="Never delete"
        options={outcomes}
        value={props.draft.keep}
        onChange={(value) => props.set('keep', value)}
      />
    </Section>
  )
}

function Timeline() {
  const [open, setOpen] = createSignal<string | undefined>('build')
  return (
    <>
      <Steps steps={sampleSteps} open={open()} onOpen={setOpen}>
        {(step) => (
          <Log
            of={step().id}
            title={step().title}
            state={step().state}
            cause={
              step().state === 'bad'
                ? 'Unresolved reference: shareSheet'
                : undefined
            }
            lines={sampleLines}
          />
        )}
      </Steps>
      <Section title="Drawn">
        <Row title="Strip" meta="One mark a build, one link">
          <Strip label="Last 4 builds, 1 failed" marks={sampleMarks} />
        </Row>
        <Row
          title="Strip, measured"
          meta="Grey, against its limit"
          number="1.2%"
        >
          <Strip
            label="Crashes from 0.8% to 1.2%"
            marks={sampleValues}
            limit={0.5}
          />
        </Row>
        <Row title="Meter" meta="A share of everyone">
          <Meter label="Rolled out" share={0.2} text="20%" />
        </Row>
        <Row title="Meter, measured" meta="Grey, against its limit">
          <Meter
            label="Crashes"
            share={0.4}
            text="0.9%"
            limit={0.5}
            end="limit 1.1%"
          />
        </Row>
        <Row title="Meter, stopped" meta="A share that is stuck">
          <Meter label="Rolled out" share={0.5} text="50%" bad />
        </Row>
      </Section>
    </>
  )
}

export default function Kit() {
  const overlays = useOverlays()
  const [saved, setSaved] = createSignal<Draft>(initial)
  const [draft, setDraft] = createStore<Draft>(structuredClone(initial))
  const [sheet, setSheet] = createSignal(false)
  const set = <Key extends keyof Draft>(key: Key, value: Draft[Key]) =>
    setDraft((state) => {
      state[key] = value
    })
  const changes = createMemo(
    () =>
      draftKeys.filter(
        (key) => JSON.stringify(draft[key]) !== JSON.stringify(saved()[key]),
      ).length,
  )
  const ask = async () => {
    const yes = await overlays.confirm({
      title: 'Delete build #48?',
      consequence: 'Its log and files are removed for everyone.',
      verb: 'Delete',
    })
    overlays.notify(yes ? 'Confirmed' : 'Kept')
  }

  return (
    <Page
      title="Kit"
      crumbs={[{ title: 'Oore', href: '/' }, { title: 'Kit' }]}
      meta="17 parts · one stylesheet"
      state={{ is: 'run', text: 'Step 1 of 8', meta: 'App skeleton' }}
      facts={[
        { label: 'Runtime', value: 'Solid 2.0' },
        { label: 'Parts', value: 'UI SDK' },
        { label: 'Server data', value: 'Solid Query' },
        { label: 'Commit', value: <Mono>8a4b368</Mono> },
      ]}
      action={{ verb: 'Open sheet', onAct: () => setSheet(true) }}
      menu={[
        { title: 'Show a toast', onAct: () => overlays.notify('Saved') },
        { title: 'Ask to confirm', onAct: () => void ask() },
      ]}
      unsaved={{
        count: changes(),
        onDiscard: () => setDraft(() => structuredClone(saved())),
        onSave: () => {
          setSaved(structuredClone(snapshot(draft)))
          overlays.notify('Saved')
        },
      }}
    >
      <Tabs
        label="Kit parts"
        tabs={[
          { id: 'rows', title: 'Rows', body: () => <Rows /> },
          {
            id: 'fields',
            title: 'Fields',
            count: 7,
            body: () => <Fields draft={draft} set={set} />,
          },
          { id: 'build', title: 'Build', body: () => <Timeline /> },
          {
            id: 'empty',
            title: 'Empty',
            body: () => (
              <Empty
                title="No apps yet"
                action={{
                  verb: 'Add app',
                  icon: 'plus',
                  onAct: () => setSheet(true),
                }}
              />
            ),
          },
        ]}
      />
      <Sheet
        open={sheet()}
        title="Add app"
        verb="Add"
        onClose={() => setSheet(false)}
        onDone={() => {
          setSheet(false)
          overlays.notify(`${draft.name} added`)
        }}
      >
        <Field
          kind="text"
          label="Name"
          value={draft.name}
          onChange={(value) => set('name', value)}
        />
        <Field
          kind="code"
          label="Branch"
          value={draft.branch}
          onChange={(value) => set('branch', value)}
        />
      </Sheet>
    </Page>
  )
}
