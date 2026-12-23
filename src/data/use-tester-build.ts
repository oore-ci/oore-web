// What a tester's build page asks for: the notes of the version, and
// adding the iPhone that opened the page to the app's Apple team.
import { createDeviceRegistration } from '@oore/client/operations'
import {
  getDeviceRegistrationOptions,
  getReleaseNotesOptions,
} from '@oore/client/solid-query'
import { useMutation, useQuery } from '@tanstack/solid-query'
import { optional, when } from './cache'
import { client } from './client'
import { registeringPoll } from './tester-build'

/** What is new in a version, when someone wrote it down. */
export function useReleaseNotes(
  projectId: () => string,
  versionName: () => string | null | undefined,
) {
  return useQuery(() => {
    const version = versionName()
    return when(
      optional(
        getReleaseNotesOptions({
          client: client(),
          path: { project_id: projectId(), version_name: version ?? '' },
        }),
      ),
      !!version,
    )
  })
}

const registrationKey = (pipelineId: string) => `oore_device_${pipelineId}`

/** The registration this browser started for a pipeline's Apple team. */
export function keptRegistration(pipelineId: string): string | undefined {
  try {
    return localStorage.getItem(registrationKey(pipelineId)) ?? undefined
  } catch {
    return undefined
  }
}

export function keepRegistration(pipelineId: string, id: string): void {
  try {
    localStorage.setItem(registrationKey(pipelineId), id)
  } catch {
    // Storage is blocked: followed until the page closes.
  }
}

/** Starts a registration: the answer names the profile to install. */
export function useStartRegistration(pipelineId: () => string) {
  return useMutation(() => {
    const api = client()
    const path = { pipeline_id: pipelineId() }
    return {
      mutationFn: () =>
        createDeviceRegistration({ client: api, path, body: {} }),
    }
  })
}

/** Follows a registration until the phone reports back or it expires. */
export function useRegistration(registrationId: () => string) {
  return useQuery(() => ({
    ...optional(
      getDeviceRegistrationOptions({
        client: client(),
        path: { registration_id: registrationId() },
      }),
    ),
    refetchInterval: (query) => registeringPoll(query.state.data),
  }))
}
