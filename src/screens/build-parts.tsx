// The parts of a build's page that only draw: its details, the apps phones can
// install, every file it left, where it was sent and how its tests went.
import type {
  Artifact,
  Build,
  BuildTestSummary,
  Release,
} from '@oore/client/models'
import { For, Show } from 'solid-js'
import { branchOf, shortSha, startedBy, versionText } from '../data/build-cells'
import { appOf } from '../data/builds'
import { byPhones, fileLabel } from '../data/file-labels'
import { fileSize } from '../data/files'
import { installs } from '../data/installs'
import { links } from '../data/links'
import { destination, releaseDial, stateLabel } from '../data/releases'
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
  type Fact,
} from '../kit'
import { InstallButton } from './install-button'
import { useArtifactOpen } from './screen-helpers'

export function facts(
  build: Build,
  /** A person's name, where only their email is known. */
  named: (email: string) => string,
  stay: string | undefined,
  /** The build it takes its files from, when it repeats part of one. */
  source: { number: number | undefined; href: string } | undefined,
): Array<Fact> {
  const ref = branchOf(build)
  const by = build.trigger_actor && named(build.trigger_actor)
  const started = [startedBy(build), by].filter(Boolean).join(' · ')
  const at = nowSeconds()
  const app = links.app(build.project_id)
  const lane = [build.context?.pipeline_name, build.workflow]
    .filter(Boolean)
    .join(' · ')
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
    { label: 'Version', value: versionText(build) },
    { label: 'App', value: <a href={app}>{appOf(build).name}</a> },
    {
      label: 'Pipeline',
      value: lane && (
        <a href={links.pipeline(build.project_id, build.pipeline_id)}>{lane}</a>
      ),
    },
    {
      label: 'Commit',
      value: build.commit_sha && (
        <>
          <Mono>{shortSha(build)}</Mono> {build.commit_title}
        </>
      ),
    },
    { label: 'Author', value: build.commit_author },
    { label: 'Branch', value: ref && <Mono>{ref}</Mono> },
    { label: 'Started by', value: started },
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
      label: 'Repeats',
      value:
        source &&
        [...new Set((build.retry_steps ?? []).map(retryLabel))].join(', '),
    },
    { label: 'Runner', value: build.context?.runner_name },
    { label: 'Files kept', value: stay },
  ].flatMap((fact) =>
    fact.value ? [{ label: fact.label, value: fact.value }] : [],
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
      <Section title="Ready to install">
        <For each={ready()} keyed={(file) => file.id}>
          {(file) => (
            <Row
              title={fileLabel(file(), ready())}
              meta={[
                file().name,
                file().file_size && fileSize(file().file_size ?? 0),
                props.changed(file().id),
              ]
                .filter(Boolean)
                .join(' · ')}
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
            <Lines sub={props.changed(file.id)}>{file.name}</Lines>
          ),
        },
        {
          title: 'Size',
          cell: (file) => (file.file_size ? fileSize(file.file_size) : '–'),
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

/** Where this build went, and how it stands there. */
export function SentTo(props: { releases: ReadonlyArray<Release> }) {
  return (
    <Show when={props.releases.length > 0}>
      <Section title="Sent to">
        <For each={props.releases} keyed={(release) => release.id}>
          {(release) => (
            <Row
              title={destination(release())}
              href={links.release(release().id)}
              badge={{
                is: releaseDial(release(), nowSeconds()),
                text: stateLabel(release(), nowSeconds()),
              }}
            />
          )}
        </For>
      </Section>
    </Show>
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
