// What can be done with an app from any list that names it: the sidebar, and
// the list of all apps.
import { useNavigate } from '@solidjs/router'
import { links } from '../data/links'
import { can, isTester } from '../data/permissions'
import { flipPin, isPinned, PIN, UNPIN } from '../data/pins'
import { session } from '../data/session'
import type { App } from '../kit/cover'
import type { MenuItem } from '../kit/menu'

export function useAppMenu(): (app: App) => Array<MenuItem> {
  const navigate = useNavigate()
  return (app) => {
    const { role } = session()
    const href = links.app(app.id)
    const tab = (title: string): MenuItem => ({
      title,
      onAct: () => navigate(`${href}?tab=${title.toLowerCase()}`),
    })
    return [
      ...(can(role, 'builds:write')
        ? [{ title: 'Run build', onAct: () => navigate(links.run(app.id)) }]
        : []),
      {
        title: isPinned(href) ? UNPIN : PIN,
        onAct: () => flipPin({ title: app.name, href, app: app.id }),
      },
      tab('Builds'),
      ...(isTester(role) ? [] : [tab('Testers')]),
      tab('Releases'),
      tab('Health'),
      ...(can(role, 'projects:write') ? [tab('Settings')] : []),
    ]
  }
}
