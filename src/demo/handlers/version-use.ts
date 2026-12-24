import { http } from 'msw'
import { demoVersionUse } from '../data/version-use'
import { json, projectOnly } from './helpers'

export const versionUseHandlers = [
  http.get(
    '*/v1/projects/:project_id/version-use',
    projectOnly('read', 200, (_ctx, projectId) =>
      json({ ...demoVersionUse(projectId) }),
    ),
  ),
]
