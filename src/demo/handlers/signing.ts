import * as z from 'zod'
import type {
  SigningIdentity,
  SigningIdentityPipelineUse,
  SigningIdentityProfile,
} from '@oore/client/models'
import { SIGNING_IDENTITY_NAME } from '../rules'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { demoApi } from './api'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  forced,
  json,
  projectOnly,
  projectRead,
  safeParseBody,
  uid,
} from './helpers'

const DEMO_TEAM_ID = 'A1B2C3D4E5'
const BAD_NAME_MSG =
  "name must start with a letter or digit and use only letters, digits, '-' and '_' (max 64 chars)"

const reqStr = z.string().trim().min(1)
const androidSchema = z.object({
  keystore_filename: reqStr,
  keystore_base64: reqStr,
  store_password: reqStr,
  key_alias: reqStr,
  key_password: reqStr,
})
const iosSchema = z.object({
  p12_filename: reqStr,
  p12_base64: reqStr,
  p12_password: z.string(),
  profiles: z
    .array(z.object({ profile_filename: reqStr, profile_base64: reqStr }))
    .min(1, 'ios.profiles needs at least one provisioning profile'),
})
const createSchema = z.object({
  name: z.string(),
  kind: z.enum(['android_keystore', 'ios_distribution']),
  android: androidSchema.nullish(),
  ios: iosSchema.nullish(),
})
const updateSchema = z.object({
  name: z.string().nullish(),
  android: androidSchema.nullish(),
  ios: iosSchema.nullish(),
})
const pickSchema = z.object({
  enabled: z.boolean().optional(),
  identity_id: z.string().nullish(),
})

function withUses(identity: SigningIdentity): SigningIdentity {
  const pipes = demoState.pipelines.filter(
    (p) => p.project_id === identity.project_id,
  )
  const used_by = pipes.flatMap((p) =>
    (demoState.workflowSettings[p.id] ?? [])
      .filter(
        (e) =>
          e.android_identity_id === identity.id ||
          e.ios_identity_id === identity.id,
      )
      .map((e) => ({
        pipeline_id: p.id,
        pipeline_name: p.name,
        workflow: e.workflow,
      })),
  )
  const used_by_pipelines = pipes.flatMap((p) => {
    const uses: Array<SigningIdentityPipelineUse> = []
    for (const build_type of ['release', 'debug'] as const) {
      const prof = pickSchema.safeParse(
        demoState.androidSigning[p.id]?.[build_type],
      ).data
      if (prof?.enabled && prof.identity_id === identity.id) {
        uses.push({ pipeline_id: p.id, pipeline_name: p.name, build_type })
      }
    }
    const ios = pickSchema.safeParse(demoState.iosSigning[p.id]).data
    if (ios?.enabled && ios.identity_id === identity.id) {
      uses.push({ pipeline_id: p.id, pipeline_name: p.name })
    }
    return uses
  })
  return { ...identity, used_by, used_by_pipelines }
}

/** Pipelines that picked it sign no more until they have another. */
function stopSigningWith(identity: SigningIdentity) {
  for (const pipeline of demoState.pipelines) {
    if (pipeline.project_id !== identity.project_id) continue
    const android = demoState.androidSigning[pipeline.id]
    for (const build_type of ['release', 'debug'] as const) {
      const picked = pickSchema.safeParse(android?.[build_type]).data
      if (android && picked?.identity_id === identity.id) {
        android[build_type] = { build_type, enabled: false }
      }
    }
    if (demoState.iosSigning[pipeline.id]?.identity_id === identity.id) {
      delete demoState.iosSigning[pipeline.id]
    }
    for (const entry of demoState.workflowSettings[pipeline.id] ?? []) {
      if (entry.android_identity_id === identity.id)
        entry.android_identity_id = null
      if (entry.ios_identity_id === identity.id) entry.ios_identity_id = null
    }
  }
}

function validateName(
  projectId: string,
  raw: string,
  except?: string,
): string | Response {
  const name = raw.trim()
  if (!SIGNING_IDENTITY_NAME.test(name))
    return demoError(BAD_NAME_MSG, 'invalid_input')
  const taken = demoState.signingIdentities.some(
    (i) => i.project_id === projectId && i.name === name && i.id !== except,
  )
  return taken
    ? demoError(
        `This project already has a signing identity named ${name}`,
        'name_taken',
        409,
      )
    : name
}

function summarize(
  kind: SigningIdentity['kind'],
  android?: z.infer<typeof androidSchema> | null,
  ios?: z.infer<typeof iosSchema> | null,
): { error: string } | { summary: Partial<SigningIdentity> } {
  if (kind === 'android_keystore') {
    return !android || ios
      ? { error: 'an android_keystore identity takes `android` and no `ios`' }
      : {
          summary: {
            filename: android.keystore_filename,
            key_alias: android.key_alias,
          },
        }
  }
  if (!ios || android)
    return {
      error: 'an ios_distribution identity takes `ios` and no `android`',
    }
  const adHoc = ios.profiles.map((p) => /ad[-_ ]?hoc/i.test(p.profile_filename))
  if (adHoc.some(Boolean) && !adHoc.every(Boolean)) {
    return {
      error:
        'ios.profiles mixes ad hoc and App Store profiles; one identity exports one way',
    }
  }
  const expires_at = nowEpoch() + 365 * 86_400
  const profiles: Array<SigningIdentityProfile> = ios.profiles.map((p) => {
    const stem = p.profile_filename.replace(/\.mobileprovision$/i, '')
    return {
      bundle_id: stem.includes('.') ? stem : `com.acme.${stem}`,
      profile_name: stem,
      expires_at,
    }
  })
  return {
    summary: {
      filename: ios.p12_filename,
      team_id: DEMO_TEAM_ID,
      export_method: adHoc[0] ? 'ad_hoc' : 'app_store',
      expires_at,
      profiles,
    },
  }
}

const findIdentity = (projectId: string, id: string) =>
  demoState.signingIdentities.find(
    (i) => i.project_id === projectId && i.id === id,
  )

const DAY = 86_400
const DEFAULT_DAYS = 30

export const signingHandlers = [
  demoApi.listExpiringSigning(async ({ request }) => {
    await demoDelay(200)
    const persona = getDemoPersonaFromRequest(request)
    const days = new URL(request.url).searchParams.get('days') ?? DEFAULT_DAYS
    const until = nowEpoch() + Number(days) * DAY
    const signing = demoState.signingIdentities.flatMap((identity) => {
      const project = demoState.projects.find(
        (each) => each.id === identity.project_id,
      )
      if (!project || !getDemoProjectRole(persona, project.id)) return []
      const file = (
        kind: 'certificate' | 'profile',
        expires_at: number | null | undefined,
        bundle_id?: string,
      ) =>
        expires_at && expires_at <= until
          ? [
              {
                key: [`library-${kind}`, identity.id, bundle_id]
                  .filter(Boolean)
                  .join(':'),
                project_id: project.id,
                project_name: project.name,
                kind,
                bundle_id,
                name: identity.name,
                identity_id: identity.id,
                expires_at,
              },
            ]
          : []
      return [
        ...file('certificate', identity.expires_at),
        ...(identity.profiles ?? []).flatMap((profile) =>
          file('profile', profile.expires_at, profile.bundle_id),
        ),
      ]
    })
    return json({
      signing: signing.toSorted((a, b) => a.expires_at - b.expires_at),
    })
  }),

  demoApi.listSigningIdentities(
    projectRead(150, (_, projectId) =>
      json({
        identities: demoState.signingIdentities
          .filter((i) => i.project_id === projectId)
          .sort(
            (a, b) =>
              a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
          )
          .map(withUses),
      }),
    ),
  ),

  demoApi.createSigningIdentity(
    projectOnly('pipelines:write', 400, async ({ request }, projectId) => {
      const parsed = await safeParseBody(request, createSchema)
      if ('error' in parsed) return parsed.error
      const name = validateName(projectId, parsed.data.name)
      if (name instanceof Response) return name
      const summarized = summarize(
        parsed.data.kind,
        parsed.data.android,
        parsed.data.ios,
      )
      if ('error' in summarized)
        return demoError(summarized.error, 'invalid_input')
      const now = nowEpoch()
      const identity: SigningIdentity = {
        id: uid('sid-demo'),
        project_id: projectId,
        name,
        kind: parsed.data.kind,
        ...summarized.summary,
        created_at: now,
        updated_at: now,
      }
      demoState.signingIdentities.push(identity)
      return json({ identity: withUses(identity) }, 201)
    }),
  ),

  demoApi.updateSigningIdentity(
    projectOnly(
      'pipelines:write',
      350,
      async ({ params, request }, projectId) => {
        const identity = findIdentity(projectId, String(params.identity_id))
        if (!identity) return demoNotFound('Signing identity')
        const parsed = await safeParseBody(request, updateSchema)
        if ('error' in parsed) return parsed.error
        let name = identity.name
        if (parsed.data.name != null) {
          const checked = validateName(projectId, parsed.data.name, identity.id)
          if (checked instanceof Response) return checked
          name = checked
        }
        if (parsed.data.android || parsed.data.ios) {
          const summarized = summarize(
            identity.kind,
            parsed.data.android,
            parsed.data.ios,
          )
          if ('error' in summarized)
            return demoError(summarized.error, 'invalid_input')
          Object.assign(identity, {
            filename: undefined,
            key_alias: undefined,
            team_id: undefined,
            export_method: undefined,
            expires_at: undefined,
            profiles: undefined,
            ...summarized.summary,
          })
        }
        identity.name = name
        identity.updated_at = nowEpoch()
        return json({ identity: withUses(identity) })
      },
    ),
  ),

  demoApi.deleteSigningIdentity(
    projectOnly('pipelines:write', 300, ({ params, request }, projectId) => {
      const identity = findIdentity(projectId, String(params.identity_id))
      if (!identity) return demoNotFound('Signing identity')
      const used = withUses(identity)
      const force = forced(request)
      if (!force && (used.used_by_pipelines ?? []).length > 0) {
        const names = [
          ...new Set(used.used_by_pipelines!.map((u) => u.pipeline_name)),
        ]
        return demoError(
          `Pipelines sign with this identity: ${names.join(', ')}. Replace its files instead, or delete those pipelines first.`,
          'identity_in_use',
          409,
        )
      }
      if (!force && (used.used_by ?? []).length > 0) {
        const list = used
          .used_by!.map((u) => `${u.pipeline_name} (${u.workflow})`)
          .join(', ')
        return demoError(
          `Workflow settings use this identity: ${list}. Pick another there first.`,
          'identity_in_use',
          409,
        )
      }
      stopSigningWith(identity)
      demoState.signingIdentities = demoState.signingIdentities.filter(
        (c) => c.id !== identity.id,
      )
      return json({ ok: true })
    }),
  ),
]
