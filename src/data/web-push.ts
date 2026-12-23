// Notifications from Oore on this device, also while Oore is closed: the
// daemon tells the browser's push service about new builds, and `sw.js`
// shows them.
import {
  sendTestWebPush,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@oore/client/operations'
import { getWebPushConfigOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createSignal, onSettled } from 'solid-js'
import { optional, when } from './cache'
import { client } from './client'

const WORKER = '/sw.js'

/** Says it in words a person can act on; the browser's own are for code. */
export class PushRefused extends Error {}

/** On an iPhone only an Oore kept on the Home Screen can be told. */
const works = () =>
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(WORKER)
  return registration ? registration.pushManager.getSubscription() : null
}

async function subscribe(publicKey: string): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new PushRefused('This browser blocks notifications from Oore')
  }
  await navigator.serviceWorker.register(WORKER)
  const registration = await navigator.serviceWorker.ready
  const made = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  })
  const { endpoint, keys } = made.toJSON()
  if (!endpoint || !keys) throw new PushRefused('This browser cannot be told')
  await subscribeWebPush({
    client: client(),
    body: { endpoint, p256dh: keys.p256dh, auth: keys.auth },
  })
  // It is on by now; a first one that gets lost does not change that.
  await sendTestWebPush({ client: client() }).catch(() => undefined)
}

async function unsubscribe(): Promise<void> {
  const now = await current()
  if (!now) return
  await unsubscribeWebPush({
    client: client(),
    body: { endpoint: now.endpoint },
  })
  await now.unsubscribe()
}

export function usePush() {
  const [endpoint, setEndpoint] = createSignal<string>()
  const [pending, setPending] = createSignal(false)
  const look = async () => {
    try {
      setEndpoint((await current())?.endpoint)
    } catch {
      // A browser that will not say has nothing to be told with.
    }
  }
  onSettled(() => {
    if (works()) void look()
  })
  const config = useQuery(() =>
    when(
      optional(
        getWebPushConfigOptions({
          client: client(),
          query: { endpoint: endpoint() },
        }),
      ),
      works(),
    ),
  )
  const said = () => (config.isSuccess ? config.data : undefined)
  return {
    /** This browser can be told, and this Oore can tell it. */
    offered: () => works() && Boolean(said()?.public_key),
    on: () => endpoint() !== undefined && said()?.subscribed === true,
    pending,
    turn: async (on: boolean) => {
      setPending(true)
      try {
        if (on) await subscribe(said()?.public_key ?? '')
        else await unsubscribe()
        await look()
        await config.refetch()
      } finally {
        setPending(false)
      }
    },
  }
}
