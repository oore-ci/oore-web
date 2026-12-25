// What a person can do to a build. Each answer from the daemon refreshes
// the lists and pages that show builds.
import {
  approveBuild,
  cancelBuild,
  createArtifactInstallLink,
  generateDownloadLink,
  keepBuild,
  rejectBuild,
  rerunBuild,
  retryBuildStep,
  unkeepBuild,
} from '@oore/client/operations'
import { client } from './client'
import { NOT_WEB, webAddress } from './leaving'
import { mutateAction } from './refresh'
import { session } from './session'

export function useBuildActions(buildId: () => string) {
  const path = () => ({ build_id: buildId() })
  const act = <Sent, Made>(send: (sent: Sent) => Promise<Made>) =>
    mutateAction(send, 'Builds', 'Inbox')
  return {
    approve: act(() =>
      approveBuild({ client: client(), path: path(), body: {} }),
    ),
    keep: act((on: boolean) =>
      on
        ? keepBuild({ client: client(), path: path() })
        : unkeepBuild({ client: client(), path: path() }),
    ),
    cancel: act(() => cancelBuild({ client: client(), path: path() })),
    reject: act((reason: string) =>
      rejectBuild({
        client: client(),
        path: path(),
        body: { reason: reason.trim() || undefined },
      }),
    ),
    retryStep: act((step: string) =>
      retryBuildStep({ client: client(), path: path(), body: { step } }),
    ),
    runAgain: act(() => rerunBuild({ client: client(), path: path() })),
  }
}

/** `link` as a whole address on the Oore in use, when a browser may open it. */
function opened(link: string): string {
  const { href, protocol } = new URL(link, session().instance.baseUrl)
  // iPhones install through their own kind of address.
  if (protocol !== 'itms-services:' && !webAddress(href)) {
    throw new Error(NOT_WEB)
  }
  return href
}

/** A short-lived address the browser can download the file from. */
export async function downloadAddress(artifactId: string): Promise<string> {
  const link = await generateDownloadLink({
    client: client(),
    path: { artifact_id: artifactId },
  })
  return opened(link.download_url)
}

/**
 * A short-lived address that installs the file on the phone that opens it:
 * the download on Android, the install prompt on an iPhone.
 */
export async function installAddress(artifactId: string): Promise<string> {
  const link = await createArtifactInstallLink({
    client: client(),
    path: { artifact_id: artifactId },
  })
  return opened(link.install_url)
}
