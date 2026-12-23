// This browser says when a build you started ends, while Oore is out of
// sight. It loads when the first such build ends, and asks the daemon about
// that one build only.
import type { BuildChangedEvent } from '@oore/client/models'
import { getBuildOptions, getMeOptions } from '@oore/client/solid-query'
import { outcome } from './builds'
import { cache, scoped } from './cache'
import { client } from './client'
import { links } from './links'

const told = new Set<string>()

export async function tellOf(event: BuildChangedEvent): Promise<void> {
  if (told.has(event.build_id)) return
  told.add(event.build_id)
  const mine = scoped(getMeOptions({ client: client() }))
  const asked = scoped(
    getBuildOptions({ client: client(), path: { build_id: event.build_id } }),
  )
  try {
    const [{ user }, { build }] = await Promise.all([
      cache.ensureQueryData({ queryKey: mine.queryKey, queryFn: mine.queryFn }),
      cache.fetchQuery({ queryKey: asked.queryKey, queryFn: asked.queryFn }),
    ])
    if (build.trigger_actor !== user.email) return
    const how = outcome(build, build.finished_at ?? build.updated_at).bad
    const note = new Notification(
      `#${build.build_number} ${how?.toLowerCase() ?? 'succeeded'}`,
      {
        body: [build.context?.project_name, build.commit_title]
          .filter(Boolean)
          .join(' · '),
        tag: build.id,
      },
    )
    note.addEventListener('click', () => {
      window.focus()
      location.assign(links.build(build.id))
    })
  } catch {
    // A phone's browser has no plain notifications, and a build may be gone.
  }
}
