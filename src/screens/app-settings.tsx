// An app's settings: what it signs with, the stores it publishes to, who is
// in it, and its secrets.
import type { Project } from '@oore/client/models'
import { useAppActions } from '../data/app-actions'
import { Access } from './app-access'
import { AppStorage } from './app-storage'
import { Stores } from './app-stores'
import { Secrets } from './secrets'

export function AppSettings(props: { project: Project }) {
  const actions = useAppActions(() => props.project.id)
  return (
    <>
      <Stores project={props.project} actions={actions} />
      <Access project={props.project} actions={actions} />
      <Secrets scope={{ projectId: props.project.id }} />
      <AppStorage projectId={props.project.id} />
    </>
  )
}
