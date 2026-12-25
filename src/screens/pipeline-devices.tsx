// The devices an ad hoc pipeline's builds install on. Oore registers them
// with Apple and refreshes the profiles, so the next build carries them.
import type { Pipeline } from '@oore/client/models'
import { registerPipelineIosDevice } from '@oore/client/operations'
import {
  getPipelineIosSigningOptions,
  listPipelineIosDevicesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { unanswered, coming, answer } from '../data/answer'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import {
  deviceError,
  isOff,
  shortUdid,
  type DeviceEdit,
} from '../data/device-ids'
import { mutateActionAsked } from '../data/refresh'
import { ago, nowSeconds } from '../data/time'
import { Empty, Field, Mono, Row, Section, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

export function PipelineDevices(props: { pipeline: Pipeline }) {
  const overlays = useOverlays()
  const path = () => ({ pipeline_id: props.pipeline.id })
  const ios = () => props.pipeline.execution_config.platforms.includes('ios')
  const signing = useQuery(() =>
    when(
      optional(
        getPipelineIosSigningOptions({ client: client(), path: path() }),
      ),
      ios(),
    ),
  )
  /** Only an ad hoc build asks which devices it may open on. */
  const lists = () => {
    const now = ios() ? answer(signing) : undefined
    return now?.enabled === true && now.export_method === 'ad_hoc'
  }
  /** Apple takes a device from whoever holds its key. */
  const registers = () => {
    const now = answer(signing)
    return Boolean(now?.has_api_key || now?.shared_api_key)
  }
  const listed = useQuery(() =>
    when(
      optional(
        listPipelineIosDevicesOptions({ client: client(), path: path() }),
      ),
      lists(),
    ),
  )
  const devices = () => (lists() ? (answer(listed)?.devices ?? []) : [])
  const add = mutateActionAsked(
    (body: DeviceEdit) =>
      registerPipelineIosDevice({ client: client(), path: path(), body }),
    'listPipelineIosDevices',
    'getPipelineIosSigning',
  )
  const sheet = useSheetDraft<DeviceEdit>(add)
  const register = async () => {
    const now = sheet.draft()
    if (!now) return
    const wrong = deviceError(now, devices())
    if (wrong) {
      sheet.refuse(...wrong)
      return
    }
    await sheet.submit(
      () => add.mutate({ name: now.name.trim(), udid: now.udid.trim() }),
      (made) => overlays.notify(`${made.device.name} gets the next build`),
    )
  }
  return (
    <Show when={lists()}>
      <Section
        title="Test devices"
        count={devices().length || undefined}
        action={
          registers()
            ? {
                verb: 'Add device',
                onAct: () => sheet.open({ name: '', udid: '' }),
              }
            : undefined
        }
      >
        <Show when={devices().length === 0 && !coming(listed)}>
          <Show
            when={!unanswered(listed)}
            fallback={
              <Empty
                title="The devices did not load"
                action={{
                  verb: 'Try again',
                  onAct: () => void listed.refetch(),
                }}
              />
            }
          >
            <Empty title="No devices yet" />
          </Show>
        </Show>
        <For each={devices()} keyed={(device) => device.id}>
          {(device) => (
            <Row
              title={device().name}
              meta={<Mono>{shortUdid(device().udid)}</Mono>}
              end={{
                text: isOff(device())
                  ? 'Turned off by Apple'
                  : `Added ${ago(nowSeconds() - device().added_at)}`,
              }}
            />
          )}
        </For>
        <Sheet
          open={sheet.isOpen()}
          title="Add device"
          verb="Add"
          pending={add.isPending}
          error={sheet.error(add, 'Could not add the device')}
          onClose={sheet.close}
          onDone={() => void register()}
        >
          <Field
            kind="text"
            label="Name"
            placeholder="Mina’s iPhone"
            value={sheet.draft()?.name ?? ''}
            error={sheet.wrong('name')}
            onChange={sheet.field('name')}
          />
          <Field
            kind="code"
            label="Device ID (UDID)"
            placeholder="00008110-000A34E10C9B801E"
            value={sheet.draft()?.udid ?? ''}
            error={sheet.wrong('udid')}
            onChange={sheet.field('udid')}
          />
        </Sheet>
      </Section>
    </Show>
  )
}
