// An app's settings on one page: the app itself, what its builds sign with,
// who may open it and what it keeps.
import type { Project } from '@oore/client/models'
import { Show } from 'solid-js'
import { useAppActions } from '../data/app-actions'
import { Access } from './app-access'
import { AppCredentials } from './app-credentials'
import { AppGeneral, DeleteApp } from './app-general'
import type { useAppLogo } from './app-logo'
import { AppStorage } from './app-storage'

export function AppSettings(props: {
  project: Project
  logo: ReturnType<typeof useAppLogo>
  /** May change the app itself, not only what it signs with. */
  owns: boolean
}) {
  const actions = useAppActions(() => props.project.id)
  return (
    <>
      <Show when={props.owns}>
        <AppGeneral
          project={props.project}
          actions={actions}
          logo={props.logo}
        />
      </Show>
      <AppCredentials project={props.project} />
      <Show when={props.owns}>
        <Access project={props.project} actions={actions} />
        <AppStorage projectId={props.project.id} />
        <DeleteApp project={props.project} actions={actions} />
      </Show>
    </>
  )
}
