// Add app: pick the repository, or on a Local Only Oore type the folder; its
// name and branch are filled in. Without a source yet, it connects one first.
import type { Integration, IntegrationRepository } from '@oore/client/models'
import { listSourceRepositories } from '@oore/client/operations'
import { useNavigate } from '@solidjs/router'
import { createEffect, createSignal, onFlush, Show } from 'solid-js'
import {
  addAppRefusal,
  appMissing,
  appRequest,
  folderName,
} from '../data/add-app'
import { client } from '../data/client'
import { listed } from '../data/credentials'
import { links } from '../data/links'
import { needsAuthorization } from '../data/sources'
import {
  useAddApp,
  useAddsFromFolder,
  useLacksSource,
} from '../data/use-add-app'
import { Button, Field, Row, Sheet, useOverlays } from '../kit'
import { ConnectSource } from './connect-source'

const MATCHES = 20

interface Asked {
  open: boolean
  /** The repository it is for, when it was opened from that. */
  repository?: IntegrationRepository
  /** The folder `oore setup` was told the app is in. */
  path?: string
  onClose: () => void
}

/** Where there is no source yet, connects one before it asks for the app. */
export function AddApp(props: Asked) {
  const navigate = useNavigate()
  const folder = useAddsFromFolder()
  const lacksSource = useLacksSource(() => props.open && !props.repository)
  const [connected, setConnected] = createSignal(false)
  /** Nothing opens in the moment before it is known. */
  const ready = (first: boolean) =>
    props.open && (connected() ? !first : lacksSource() === first)
  const next = (source: Integration) => {
    if (needsAuthorization(source)) {
      props.onClose()
      navigate(links.source(source.id))
      return
    }
    setConnected(true)
  }
  return (
    <>
      <ConnectSource
        open={ready(true)}
        title="Where the code is"
        onClose={() => props.onClose()}
        onConnected={next}
      />
      <AppSheet {...props} open={ready(false)} folder={folder()} />
    </>
  )
}

function AppSheet(props: Asked & { folder: boolean }) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const add = useAddApp()
  const seen = new Map<string, IntegrationRepository>()
  const [repositoryId, setRepositoryId] = createSignal('')
  const [path, setPath] = createSignal(() => props.path ?? '')
  const [typedName, setTypedName] = createSignal<string>()
  const [typedBranch, setTypedBranch] = createSignal<string>()
  const [missing, setMissing] = createSignal<ReturnType<typeof appMissing>>()
  const wrong = (field: 'path' | 'repository' | 'name') =>
    missing()?.[0] === field ? missing()?.[1] : undefined
  // Asked now and then: the repository knows its own.
  const [more, setMore] = createSignal(false)

  const resetDraft = () => {
    add.reset()
    const { repository: from } = props
    if (from) seen.set(from.id, from)
    setRepositoryId(from?.id ?? '')
    setPath(props.path ?? '')
    setTypedName(undefined)
    setTypedBranch(undefined)
    setMissing(undefined)
    setMore(false)
  }
  createEffect(
    () => props.open,
    (open) => {
      if (open) resetDraft()
    },
  )

  const repository = () => seen.get(repositoryId())
  const name = () =>
    typedName() ??
    (props.folder
      ? folderName(path())
      : (repository()?.full_name.split('/').at(-1) ?? ''))
  const branch = () => typedBranch() ?? repository()?.default_branch ?? ''

  // Typing anything answers it.
  createEffect(
    () => [path(), repositoryId(), name(), branch()],
    () => {
      setMissing(undefined)
    },
  )

  const find = async (text: string, signal?: AbortSignal) => {
    const found = await listSourceRepositories({
      client: client(),
      query: { q: text.trim() || undefined, limit: MATCHES },
      signal,
    })
    for (const each of found.repositories) seen.set(each.id, each)
    return found.repositories.map((each) => ({
      id: each.id,
      title: each.full_name,
    }))
  }
  const done = async () => {
    const body = appRequest({
      folder: props.folder,
      path: path(),
      repositoryId: repositoryId(),
      name: name(),
      branch: branch(),
    })
    if (!body) {
      setMissing(
        appMissing({
          folder: props.folder,
          path: path(),
          repositoryId: repositoryId(),
          name: name(),
        }),
      )
      return
    }
    try {
      const made = await add.mutate(body)
      onFlush(() => props.onClose())
      const { pipelines, project } = made
      if (pipelines.length === 0) {
        navigate(links.addPipeline(project.id))
        return
      }
      navigate(links.app(project.id))
      const names = listed(pipelines.map((each) => each.name))
      overlays.notify(
        `${project.name} added with ${pipelines.length === 1 ? 'the pipeline' : 'pipelines'} ${names}`,
      )
    } catch {
      // The sheet stays open and says so.
    }
  }

  return (
    <Sheet
      open={props.open}
      title="Add app"
      verb="Add"
      pending={add.isPending}
      error={add.isError ? addAppRefusal(add.error) : undefined}
      onClose={() => props.onClose()}
      onDone={() => void done()}
    >
      <Show
        when={props.folder}
        fallback={
          <Show
            when={props.repository}
            fallback={
              <Field
                kind="search"
                label="Repository"
                value={repositoryId()}
                none="No repositories"
                error={wrong('repository')}
                find={find}
                onChange={setRepositoryId}
              />
            }
          >
            {(from) => <Row title="Repository">{from().full_name}</Row>}
          </Show>
        }
      >
        <Field
          kind="code"
          label="Folder on this Mac"
          value={path()}
          error={wrong('path')}
          placeholder="/Users/you/code/my_app"
          onChange={setPath}
        />
      </Show>
      <Field
        kind="text"
        label="Name"
        value={name()}
        error={wrong('name')}
        onChange={setTypedName}
      />
      <Show
        when={more()}
        fallback={
          <Row
            title={
              <Button quiet onClick={() => setMore(true)}>
                More options
              </Button>
            }
          />
        }
      >
        <Field
          kind="code"
          label="Default branch"
          value={branch()}
          placeholder="main"
          onChange={setTypedBranch}
        />
      </Show>
    </Sheet>
  )
}
