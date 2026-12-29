// The apps whose releases a person hears about, picked where it says so.
import { useAccountActions } from '../data/account-actions'
import { appChoices } from '../data/apps'
import { useAppList } from '../data/use-every-app'
import { Show } from 'solid-js'
import { Field } from '../kit'
import { useActionRunner } from './screen-helpers'

export function Followed() {
  const apps = useAppList()
  const actions = useAccountActions()
  const runner = useActionRunner()
  const followed = () =>
    apps()
      .filter((app) => app.is_favorite)
      .map((app) => app.id)
  const choose = (ids: Array<string>) => {
    const now = followed()
    const changed = [
      ...ids.filter((id) => !now.includes(id)),
      ...now.filter((id) => !ids.includes(id)),
    ]
    void runner.run(
      () =>
        Promise.all(
          changed.map((id) =>
            actions.follow.mutate({ id, on: ids.includes(id) }),
          ),
        ),
      { failed: 'Could not change that' },
    )
  }
  return (
    <Show when={apps().length > 0}>
      <Field
        kind="checks"
        label="Apps I follow"
        value={followed()}
        options={appChoices(apps())}
        onChange={choose}
      />
    </Show>
  )
}
