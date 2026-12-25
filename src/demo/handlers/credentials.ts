import { demoCredentials } from '../credentials'
import { demoState } from '../state'
import { demoApi } from './api'
import { instanceOnly, json, projectOnly } from './helpers'

export const credentialHandlers = [
  demoApi.listInstanceCredentials(
    instanceOnly('instance_settings:read', 150, () =>
      json({ credentials: demoCredentials(undefined, []) }),
    ),
  ),
  demoApi.listProjectCredentials(
    projectOnly('pipelines:write', 150, (_, projectId) =>
      json({
        credentials: demoCredentials(
          projectId,
          demoState.signingIdentities.filter(
            (identity) => identity.project_id === projectId,
          ),
        ),
      }),
    ),
  ),
]
