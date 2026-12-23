// Whether this browser is told about new builds, also while Oore is closed.
import { refusal } from '../data/refusal'
import { PushRefused, usePush } from '../data/web-push'
import { useOverlays } from '../kit'

export function usePushToggle() {
  const overlays = useOverlays()
  const push = usePush()
  const turn = async (on: boolean) => {
    try {
      await push.turn(on)
      overlays.notify(
        on ? 'New builds are told here' : 'New builds are not told here',
      )
    } catch (cause) {
      overlays.notify(
        cause instanceof PushRefused
          ? cause.message
          : refusal(cause, 'Could not change notifications'),
      )
    }
  }
  return { ...push, turn }
}
