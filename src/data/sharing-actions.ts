// Sending a build to people, the links that install one, and what testers
// wrote about it.
import type { BuildPlatform } from '@oore/client/models'
import {
  createBuildFeedback,
  createLatestInstallLink,
  createScopedDownloadToken,
  deleteLatestInstallLink,
  getBuildFeedbackScreenshot,
  revokeScopedDownloadToken,
  sendBuildToGroup,
} from '@oore/client/operations'
import {
  listBuildFeedbackOptions,
  listBuildInstallsOptions,
  listBuildSharesOptions,
  listLatestInstallLinksOptions,
  listScopedDownloadTokensOptions,
  listTesterGroupsOptions,
} from '@oore/client/solid-query'
import { useQueries, useQuery } from '@tanstack/solid-query'
import { optional, when } from './cache'
import { client } from './client'
import { mutateAction, mutateActionAsked } from './refresh'
import { session } from './session'
import { unanswered, known } from './answer'

const absolute = (address: string) =>
  new URL(address, session().instance.baseUrl).href

/** Who this build was sent to, and who put it on a phone. */
export function useShares(buildId: () => string, wanted: () => boolean) {
  const path = () => ({ build_id: buildId() })
  const shares = useQuery(() =>
    when(
      optional(listBuildSharesOptions({ client: client(), path: path() })),
      wanted(),
    ),
  )
  const installs = useQuery(() =>
    when(
      optional(listBuildInstallsOptions({ client: client(), path: path() })),
      wanted(),
    ),
  )
  return {
    shares: () => (shares.isSuccess ? (shares.data?.shares ?? []) : []),
    installs: () => (installs.isSuccess ? (installs.data?.installs ?? []) : []),
  }
}

export function useGroups(wanted: () => boolean) {
  const listed = useQuery(() =>
    when(optional(listTesterGroupsOptions({ client: client() })), wanted()),
  )
  return () => (listed.isSuccess ? listed.data?.groups : undefined)
}

export function useSend(buildId: () => string) {
  return mutateAction(
    (sent: { groupId: string; message: string }) =>
      sendBuildToGroup({
        client: client(),
        path: { build_id: buildId() },
        body: {
          group_id: sent.groupId,
          message: sent.message.trim() || undefined,
        },
      }),
    'Testers',
  )
}

/** The links that open one file, asked only while someone looks at them. */
export function useFileLinks(
  fileId: () => string | undefined,
  wanted: () => boolean,
) {
  const listed = useQuery(() =>
    when(
      optional(
        listScopedDownloadTokensOptions({
          client: client(),
          path: { artifact_id: fileId() ?? '' },
        }),
      ),
      wanted() && fileId() !== undefined,
    ),
  )
  return {
    links: () => (listed.isSuccess ? (listed.data?.tokens ?? []) : []),
    create: mutateActionAsked(
      async (asked: { fileId: string; lasts: string; once: boolean }) => {
        const made = await createScopedDownloadToken({
          client: client(),
          path: { artifact_id: asked.fileId },
          body: { ttl_secs: Number(asked.lasts), single_use: asked.once },
        })
        return absolute(made.download_url)
      },
      'listScopedDownloadTokens',
    ),
    revoke: mutateActionAsked(
      (tokenId: string) =>
        revokeScopedDownloadToken({
          client: client(),
          path: { token_id: tokenId },
        }),
      'listScopedDownloadTokens',
    ),
  }
}

/** The links that always open the newest build of some pipelines. */
export function useLatestLinks(pipelineIds: () => ReadonlyArray<string>) {
  const listed = useQueries(() => ({
    queries: pipelineIds().map((id) =>
      optional(
        listLatestInstallLinksOptions({
          client: client(),
          path: { pipeline_id: id },
        }),
      ),
    ),
  }))
  const missing = () =>
    listed.filter((one) => !one.isPending && unanswered(one))
  return {
    links: () =>
      listed
        .flatMap((one) => known(one)?.links ?? [])
        .toSorted((a, b) => b.created_at - a.created_at),
    coming: () => listed.some((one) => one.isPending),
    failed: () => missing().length > 0,
    retry: () => {
      for (const one of missing()) void one.refetch()
    },
    create: mutateAction(
      (asked: { pipeline: string; platform: BuildPlatform; branch: string }) =>
        createLatestInstallLink({
          client: client(),
          path: { pipeline_id: asked.pipeline },
          body: {
            platform: asked.platform,
            branch: asked.branch.trim() || undefined,
          },
        }),
      'Testers',
    ),
    remove: mutateAction(
      (linkId: string) =>
        deleteLatestInstallLink({
          client: client(),
          path: { link_id: linkId },
        }),
      'Testers',
    ),
  }
}

export function useNotes(buildId: () => string) {
  const listed = useQuery(() =>
    optional(
      listBuildFeedbackOptions({
        client: client(),
        path: { build_id: buildId() },
      }),
    ),
  )
  return () =>
    (listed.isSuccess ? (listed.data?.feedback ?? []) : []).toReversed()
}

export interface NoteSent {
  message: string
  device: string
  os: string
  version: string | undefined
  /** Base64, when a picture comes with it. */
  picture: string | undefined
}

export function useWriteNote(buildId: () => string) {
  return mutateAction(
    (note: NoteSent) =>
      createBuildFeedback({
        client: client(),
        path: { build_id: buildId() },
        body: {
          message: note.message.trim(),
          device: note.device.trim() || undefined,
          os_version: note.os.trim() || undefined,
          app_version: note.version,
          screenshot_base64: note.picture,
        },
      }),
    'Builds',
  )
}

/** The picture of a note, as an address an image can show. */
export function useScreenshot(buildId: () => string, noteId: () => string) {
  const found = useQuery(() => {
    const api = client()
    const { instance, token } = session()
    const path = { build_id: buildId(), feedback_id: noteId() }
    return {
      queryKey: [instance.id, { _id: 'noteScreenshot', ...path }],
      enabled: !!token,
      staleTime: Infinity,
      queryFn: async () => {
        const picture = await getBuildFeedbackScreenshot({
          client: api,
          path,
          parseAs: 'blob',
        })
        return URL.createObjectURL(picture)
      },
    }
  })
  return {
    src: () => known(found),
    failed: () => !found.isPending && unanswered(found),
  }
}
