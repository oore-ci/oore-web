// The iPhones and iPads an ad hoc build installs on, as Apple lists them.
import type { RegisteredIosDevice } from '@oore/client/models'

/** 40 hex digits on older devices, 8-16 on newer ones. */
const UDID = /^(?:[0-9a-f]{40}|[0-9a-f]{8}-[0-9a-f]{16})$/i

export interface DeviceEdit {
  name: string
  udid: string
}

export function deviceError(
  edit: DeviceEdit,
  known: ReadonlyArray<Pick<RegisteredIosDevice, 'name' | 'udid'>>,
): [key: keyof DeviceEdit, says: string] | undefined {
  if (edit.name.trim() === '') return ['name', 'Name the device']
  const udid = edit.udid.trim()
  if (!UDID.test(udid)) return ['udid', 'That is not a device ID']
  const same = known.find(
    (each) => each.udid.toUpperCase() === udid.toUpperCase(),
  )
  return same ? ['udid', `That is ${same.name}`] : undefined
}

/** "00008110…A01E": the ends are what people compare. */
export function shortUdid(udid: string): string {
  return udid.length > 16 ? `${udid.slice(0, 8)}…${udid.slice(-4)}` : udid
}

export const isOff = (device: Pick<RegisteredIosDevice, 'status'>): boolean =>
  device.status.toUpperCase() === 'DISABLED'
