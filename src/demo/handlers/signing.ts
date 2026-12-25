import * as z from 'zod'
import type {
  SigningIdentity,
  SigningIdentityProfile,
} from '@oore/client/models'
import { SIGNING_IDENTITY_NAME } from '../rules'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { withUses } from '../signing-uses'
import { demoApi } from './api'
import { changedKey, releaseKey } from './credentials'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  json,
  projectOnly,
  projectRead,
  safeParseBody,
  uid,
} from './helpers'

const DAY = 86_400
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
const profilesSchema = z.array(
  z.object({ profile_filename: reqStr, profile_base64: reqStr }),
)
const iosSchema = z.object({
  p12_filename: reqStr,
  p12_base64: reqStr,
  p12_password: z.string(),
  profiles: profilesSchema.min(
    1,
    'ios.profiles needs at least one provisioning profile',
  ),
})
const createSchema = z.object({
  name: z.string(),
  kind: z.enum(['android_keystore', 'ios_distribution']),
  android: androidSchema.nullish(),
  ios: iosSchema.nullish(),
})
const updateSchema = z.object({
  name: z.string().nullish(),
  android: androidSchema.partial().nullish(),
  ios: z
    .object({
      p12_filename: reqStr,
      p12_base64: reqStr,
      p12_password: z.string(),
      profiles: profilesSchema,
      keep_bundle_ids: z.array(z.string()),
    })
    .partial()
    .nullish(),
})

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

/** The demo cannot open a profile: its file name says whose it is. */
function readProfile(file: { profile_filename: string }) {
  const stem = file.profile_filename.replace(/\.mobileprovision$/i, '')
  return {
    bundle_id: stem.includes('.') ? stem : `com.acme.${stem}`,
    profile_name: stem,
    expires_at: nowEpoch() + 365 * DAY,
  } satisfies SigningIdentityProfile
}

/** Only what is sent changes, like a new profile beside the stored ones. */
function changeFiles(
  identity: SigningIdentity,
  { android, ios }: z.infer<typeof updateSchema>,
): string | undefined {
  if (android) {
    identity.filename = android.keystore_filename ?? identity.filename
    identity.key_alias = android.key_alias ?? identity.key_alias
  }
  if (!ios) return undefined
  const added = (ios.profiles ?? []).map(readProfile)
  const stays = (id: string) =>
    ios.keep_bundle_ids?.includes(id) ?? ios.profiles === undefined
  const profiles = [
    ...(identity.profiles ?? []).filter(
      (stored) =>
        stays(stored.bundle_id) &&
        !added.some((each) => each.bundle_id === stored.bundle_id),
    ),
    ...added,
  ]
  if (profiles.length === 0) return 'It needs at least one provisioning profile'
  identity.profiles = profiles
  if (ios.p12_filename) {
    identity.filename = ios.p12_filename
    identity.expires_at = nowEpoch() + 365 * DAY
  }
  return undefined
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
  const expires_at = nowEpoch() + 365 * DAY
  const profiles = ios.profiles.map(readProfile)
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
      changedKey(request, identity.id)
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
        const wrong = changeFiles(identity, parsed.data)
        if (wrong) return demoError(wrong, 'invalid_input')
        identity.name = name
        identity.updated_at = nowEpoch()
        changedKey(request, identity.id)
        return json({ identity: withUses(identity) })
      },
    ),
  ),

  demoApi.deleteSigningIdentity(
    projectOnly('pipelines:write', 300, ({ params }, projectId) => {
      const identity = findIdentity(projectId, String(params.identity_id))
      return identity
        ? releaseKey(identity.id)
        : demoNotFound('Signing identity')
    }),
  ),
]
