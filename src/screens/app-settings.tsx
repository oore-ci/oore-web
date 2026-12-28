// An app's settings: its pipelines, what they sign with, and the app itself.
import type { Project } from '@oore/client/models'
import type { JSX } from '@solidjs/web'
import { Match, Switch } from 'solid-js'
import { useAppActions } from '../data/app-actions'
import { Views } from '../kit'
import { Access } from './app-access'
import { AppCredentials } from './app-credentials'
import { AppGeneral, DeleteApp } from './app-general'
import type { useAppLogo } from './app-logo'
import { AppStorage } from './app-storage'
import { useTabParam } from './screen-helpers'

const PARTS = ['pipelines', 'signing', 'app'] as const

export function AppSettings(props: {
  project: Project
  logo: ReturnType<typeof useAppLogo>
  /** May change the app itself, not only its pipelines. */
  owns: boolean
  pipelines: () => JSX.Element
}) {
  const actions = useAppActions(() => props.project.id)
  const [part, setPart] = useTabParam(PARTS, 'pipelines', 'part')
  return (
    <>
      <Views
        label="Settings of"
        value={part()}
        onChange={setPart}
        options={[
          { id: 'pipelines', title: 'Pipelines' },
          { id: 'signing', title: 'Signing and secrets' },
          ...(props.owns ? [{ id: 'app', title: 'App and access' }] : []),
        ]}
      />
      <Switch>
        <Match when={part() === 'pipelines'}>{props.pipelines()}</Match>
        <Match when={part() === 'signing'}>
          <AppCredentials project={props.project} />
        </Match>
        <Match when={part() === 'app' && props.owns}>
          <AppGeneral
            project={props.project}
            actions={actions}
            logo={props.logo}
          />
          <Access project={props.project} actions={actions} />
          <AppStorage projectId={props.project.id} />
          <DeleteApp project={props.project} actions={actions} />
        </Match>
      </Switch>
    </>
  )
}
