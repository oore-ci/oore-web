// An app's settings: what it is called, who is in it, its secrets, how long
// its files stay, and deleting it.
import type { Project } from '@oore/client/models'
import { useAppActions } from '../data/app-actions'
import { Access } from './app-access'
import { AppGeneral, DeleteApp } from './app-general'
import type { useAppLogo } from './app-logo'
import { AppStorage } from './app-storage'
import { Secrets } from './secrets'

export function AppSettings(props: {
  project: Project
  logo: ReturnType<typeof useAppLogo>
}) {
  const actions = useAppActions(() => props.project.id)
  return (
    <>
      <AppGeneral project={props.project} actions={actions} logo={props.logo} />
      <Access project={props.project} actions={actions} />
      <Secrets scope={{ projectId: props.project.id }} />
      <AppStorage projectId={props.project.id} />
      <DeleteApp project={props.project} actions={actions} />
    </>
  )
}
