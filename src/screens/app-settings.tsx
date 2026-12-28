// An app's settings: what its builds sign with, and the app itself.
import type { Project } from '@oore/client/models'
import { Show } from 'solid-js'
import { useAppActions } from '../data/app-actions'
import { Views } from '../kit'
import { Access } from './app-access'
import { AppCredentials } from './app-credentials'
import { AppGeneral, DeleteApp } from './app-general'
import type { useAppLogo } from './app-logo'
import { AppStorage } from './app-storage'
import { useTabParam } from './screen-helpers'

const PARTS = ['signing', 'app'] as const

export function AppSettings(props: {
  project: Project
  logo: ReturnType<typeof useAppLogo>
  /** May change the app itself, not only what it signs with. */
  owns: boolean
}) {
  const actions = useAppActions(() => props.project.id)
  const [part, setPart] = useTabParam(PARTS, 'signing', 'part')
  return (
    <>
      <Show when={props.owns}>
        <Views
          label="Settings of"
          value={part()}
          onChange={setPart}
          options={[
            { id: 'signing', title: 'Signing and secrets' },
            { id: 'app', title: 'App and access' },
          ]}
        />
      </Show>
      <Show
        when={props.owns && part() === 'app'}
        fallback={<AppCredentials project={props.project} />}
      >
        <AppGeneral
          project={props.project}
          actions={actions}
          logo={props.logo}
        />
        <Access project={props.project} actions={actions} />
        <AppStorage projectId={props.project.id} />
        <DeleteApp project={props.project} actions={actions} />
      </Show>
    </>
  )
}
