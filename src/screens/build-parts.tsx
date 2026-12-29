// The parts of a build's page that only draw: its details, the apps phones can
// install, every file it left, where it was sent and how its tests went.
import type { Artifact, Build, BuildTestSummary } from '@oore/client/models'
import { For, Show } from 'solid-js'
import {
  branchOf,
  commitHref,
  platformsText,
  shortSha,
  startedBy,
} from '../data/build-cells'
import { byPhones, fileLabel } from '../data/file-labels'
import { fileSize } from '../data/files'
import { installs } from '../data/installs'
import { links } from '../data/links'
import { retryLabel } from '../data/steps'
import { moment, nowSeconds } from '../data/time'
import {
  Button,
  Icon,
  Lines,
  Meter,
  Mono,
  Row,
  Section,
  Table,
  took,
  type Fact,
  type Step,
} from '../kit'
import { InstallButton } from './install-button'
import { useArtifactOpen } from './screen-helpers'
import { joinMeta } from '../data/words'

export function facts(
  build: Build,
  /** A person's name, where only their email is known. */
  named: (email: string) => string,
  stay: string | undefined,
  /** The build it takes its files from, when it repeats part of one. */
  source: { number: number | undefined; href: string } | undefined,
): Array<Fact> {
  const by = build.trigger_actor && named(build.trigger_actor)
  const started = [startedBy(build), by].filter(Boolean).join(' · ')
  const at = nowSeconds()
  const commit = commitHref(build)
  const lane = joinMeta(build.context?.pipeline_name, build.workflow)
  return [
    { label: 'Queued', value: moment(build.queued_at, at) },
    {
      label: 'Started',
      value: build.started_at && moment(build.started_at, at),
    },
    {
      label: 'Finished',
      value: build.finished_at && moment(build.finished_at, at),
    },
    {
      label: 'Pipeline',
      value: lane && (
        <a href={links.pipeline(build.project_id, build.pipeline_id)}>{lane}</a>
      ),
    },
    { label: 'Branch', value: branchOf(build) },
    {
      label: 'Commit',
      value: commit ? (
        <a href={commit} target="_blank" rel="noreferrer">
          <Mono>{shortSha(build)}</Mono>
        </a>
      ) : (
        shortSha(build) && <Mono>{shortSha(build)}</Mono>
      ),
    },
    { label: 'Platforms', value: platformsText(build) },
    { label: 'Author', value: build.commit_author },
    { label: 'Triggered by', value: started },
    {
      label: 'Approved by',
      value:
        build.approval?.state === 'approved' && build.approval.decided_by
          ? named(build.approval.decided_by)
          : undefined,
    },
    {
      label: 'Retry of',
      value: source && (
        <a href={source.href}>
          {source.number ? `#${source.number}` : 'An earlier build'}
        </a>
      ),
    },
    {
      label: 'Re-run of',
      value:
        source &&
        [...new Set((build.retry_steps ?? []).map(retryLabel))].join(', '),
    },
    { label: 'Runner', value: build.context?.runner_name },
    { label: 'Artifact retention', value: stay },
  ].flatMap((fact) =>
    fact.value ? [{ label: fact.label, value: fact.value }] : [],
  )
}

/** Every step, with how it went and how long it took. Each opens its log. */
export function StepList(props: {
  steps: ReadonlyArray<Step>
  href: (step: string) => string
}) {
  return (
    <Show when={props.steps.length > 0}>
      <Section title="Steps">
        <For each={props.steps} keyed={(step) => step.id}>
          {(step) => {
            const ran = () => !['wait', 'skip'].includes(step().state)
            return (
              <Row
                lined
                state={step().state}
                title={step().title}
                href={ran() ? props.href(step().id) : undefined}
                when={ran() ? took(step().duration) : undefined}
              />
            )
          }}
        </For>
      </Section>
    </Show>
  )
}

/** The files phones can install, for the build's first tab. */
export function Apps(props: {
  files: Array<Artifact>
  changed: (fileId: string) => string | undefined
}) {
  const ready = () =>
    byPhones(props.files.filter((file) => installs(file, nowSeconds())))
  return (
    <Show when={ready().length > 0}>
      <Section title="Install">
        <For each={ready()} keyed={(file) => file.id}>
          {(file) => (
            <Row
              title={fileLabel(file(), ready())}
              meta={joinMeta(
                file().name,
                file().file_size && fileSize(file().file_size ?? 0),
                props.changed(file().id),
              )}
            >
              <InstallButton file={file()} />
            </Row>
          )}
        </For>
      </Section>
    </Show>
  )
}

export function Files(props: {
  files: Array<Artifact>
  /** How a file changed in size, when it did. */
  changed: (fileId: string) => string | undefined
}) {
  const { openingId, open } = useArtifactOpen()
  return (
    <Table
      label="Artifacts"
      items={props.files}
      id={(file) => file.id}
      columns={[
        {
          title: 'File',
          grow: 2,
          cell: (file) => (
            <Lines phone={{ under: [props.changed(file.id)] }}>
              {file.name}
            </Lines>
          ),
        },
        {
          title: 'Size',
          cell: (file) => (file.file_size ? fileSize(file.file_size) : '–'),
        },
        {
          title: 'Change',
          has: (file) => Boolean(props.changed(file.id)),
          cell: (file) => props.changed(file.id) ?? '–',
        },
        {
          title: 'Download',
          fit: true,
          keep: true,
          cell: (file) => (
            <Button
              label={`Download ${file.name}`}
              pending={openingId() === file.id}
              onClick={() => void open(file, 'download')}
            >
              <Icon name="install" />
            </Button>
          ),
        },
      ]}
    />
  )
}

export function Tests(props: { summary: BuildTestSummary }) {
  return (
    <Section title="Tests">
      <Meter
        label="Passed"
        share={
          (props.summary.total - props.summary.failed) / props.summary.total
        }
        text={`${props.summary.passed} of ${props.summary.total}`}
        end={
          props.summary.skipped ? `${props.summary.skipped} skipped` : undefined
        }
        rest={props.summary.failed > 0 ? 'bad' : undefined}
      />
    </Section>
  )
}
