// Getting builds to people: sends to tester groups, install links, who
// installed what, and what testers wrote back.
import { HttpResponse } from 'msw'
import * as z from 'zod'
import type {
  ArtifactDownloadTokenSummary,
  ArtifactInstall,
  BuildFeedback,
  BuildShare,
  LatestInstallLink,
} from '@oore/client/models'
import { getDemoPersonaFromRequest } from '../personas'
import { BUILD_IDS, PIPELINE_IDS, PROJECT_IDS, USER_IDS, ago } from '../seed'
import { demoState } from '../state'
import { demoApi } from './api'
import {
  nowEpoch,
  buildOnly,
  demoDelay,
  demoError,
  demoNotFound,
  findVisibleBuild,
  json,
  parseBody,
  pipelineOnly,
  uid,
} from './helpers'

const HOUR = 3600
const DAY = 24 * HOUR
const OWNER = 'demo+owner@oore.build'

const recipient = (userId: string, installedAgo?: number) => {
  const user = demoState.users.find((each) => each.id === userId)
  return {
    user_id: userId,
    email: user?.email ?? 'someone@oore.build',
    name: user?.display_name,
    installed_at: installedAgo === undefined ? null : ago(installedAgo),
    no_access: false,
  }
}

const sharesOf = new Map<string, Array<BuildShare>>()
/** The sends the demo starts with, written once the demo's people are known. */
function shares(buildId: string): Array<BuildShare> {
  if (sharesOf.size === 0) {
    sharesOf.set(BUILD_IDS.succeeded1, [
      {
        id: 'share-demo-001',
        build_id: BUILD_IDS.succeeded1,
        group_id: 'tg-demo-qa',
        group_name: 'QA team',
        message: 'Please try promo codes and the new card form',
        recipients: [
          recipient(USER_IDS.qaViewer, 2 * HOUR),
          recipient(USER_IDS.developer, HOUR),
          recipient(USER_IDS.admin),
        ],
        sent_at: ago(3 * HOUR),
        sent_by_email: OWNER,
      },
    ])
  }
  return sharesOf.get(buildId) ?? []
}

const installs: Array<ArtifactInstall & { build_id: string }> = [
  ['art-001', 'demo+qa@oore.build', 2 * HOUR, 'install_page'],
  ['art-005', 'demo+developer@oore.build', HOUR, 'install_page'],
  ['art-001', undefined, 40 * 60, 'share_link'],
].map(([artifact, email, at, via]) => ({
  artifact_id: String(artifact),
  build_id: BUILD_IDS.succeeded1,
  user_email: email === undefined ? null : String(email),
  installed_at: ago(Number(at)),
  via: String(via),
}))

const downloadLinks: Array<ArtifactDownloadTokenSummary> = [
  {
    id: 'dl-demo-001',
    artifact_id: 'art-001',
    prefix: 'dl_8fk2',
    created_by: USER_IDS.owner,
    created_by_email: OWNER,
    created_at: ago(2 * HOUR),
    expires_at: nowEpoch() + 22 * HOUR,
    is_expired: false,
    is_revoked: false,
    is_used: true,
    used_at: ago(40 * 60),
    single_use: false,
  },
]

let latestLinks: Array<LatestInstallLink> = [
  {
    id: 'latest-demo-001',
    pipeline_id: PIPELINE_IDS.shopAndroid,
    project_id: PROJECT_IDS.flutterShop,
    platform: 'android',
    branch: 'main',
    prefix: 'lt_3hqd',
    created_at: ago(20 * DAY),
    created_by_email: OWNER,
    last_used_at: ago(2 * HOUR),
    use_count: 37,
  },
  {
    id: 'latest-demo-002',
    pipeline_id: PIPELINE_IDS.paymentsAll,
    project_id: PROJECT_IDS.nativePayments,
    platform: 'ios',
    branch: null,
    prefix: 'lt_v9wa',
    created_at: ago(9 * DAY),
    created_by_email: 'demo+developer@oore.build',
    last_used_at: null,
    use_count: 0,
  },
]

const sendSchema = z.object({
  group_id: z.string(),
  message: z.string().max(1000).nullish(),
})
const tokenSchema = z.object({
  single_use: z.boolean().optional(),
  ttl_secs: z.number().nullish(),
})
const latestSchema = z.object({
  platform: z.enum(['android', 'ios', 'macos']),
  branch: z.string().nullish(),
})
const noteSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  device: z.string().nullish(),
  os_version: z.string().nullish(),
  app_version: z.string().nullish(),
  artifact_id: z.string().nullish(),
  screenshot_base64: z.string().nullish(),
})

/** Screenshots sent while the demo is open, by note. */
const screenshots = new Map<string, Blob>()

/** The cart the demo's tester wrote about, with its button over the total. */
const CART = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="720" font-family="Inter,system-ui,sans-serif">
<rect width="360" height="720" fill="#f7f7f8"/><rect width="360" height="88" fill="#fff"/>
<text x="24" y="62" font-size="22" font-weight="600" fill="#16181d">Cart</text>
<g fill="#fff"><rect x="16" y="108" width="328" height="96" rx="14"/><rect x="16" y="216" width="328" height="96" rx="14"/><rect x="16" y="332" width="328" height="56" rx="14"/></g>
<rect x="28" y="120" width="72" height="72" rx="10" fill="#cfe0ff"/><rect x="28" y="228" width="72" height="72" rx="10" fill="#ffe1c7"/>
<g font-size="16" fill="#16181d"><text x="116" y="150">Trail running shoes</text><text x="116" y="258">Wool socks, 3 pairs</text><text x="32" y="366">SPRING10</text></g>
<g font-size="15" fill="#6b7080"><text x="116" y="176">$89.00</text><text x="116" y="284">$24.00</text><text x="272" y="366">-$11.30</text></g>
<text x="24" y="640" font-size="18" font-weight="600" fill="#16181d">Total</text><text x="250" y="640" font-size="18" font-weight="600" fill="#16181d">$101.70</text>
<rect x="16" y="612" width="328" height="52" rx="14" fill="#2f6fed" fill-opacity=".94"/><text x="180" y="644" font-size="17" font-weight="600" fill="#fff" text-anchor="middle">Pay</text></svg>`

export const sharingHandlers = [
  demoApi.listBuildShares(async ({ params, request }) => {
    await demoDelay(120)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    return json({ shares: shares(build.id) })
  }),

  demoApi.sendBuildToGroup(
    buildOnly('builds:write', 350, async ({ request }, build) => {
      const body = await parseBody(request, sendSchema)
      const group = demoState.testerGroups.get(body.group_id)
      if (!group) return demoNotFound('Group')
      const share: BuildShare = {
        id: uid('share-demo'),
        build_id: build.id,
        group_id: group.id,
        group_name: group.name,
        message: body.message,
        recipients: group.members.map((member) => recipient(member.user_id)),
        sent_at: nowEpoch(),
        sent_by_email: getDemoPersonaFromRequest(request).email,
      }
      sharesOf.set(build.id, [share, ...shares(build.id)])
      return json(share)
    }),
  ),

  demoApi.listBuildInstalls(async ({ params, request }) => {
    await demoDelay(120)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    return json({
      installs: installs
        .filter((install) => install.build_id === build.id)
        .toSorted((a, b) => b.installed_at - a.installed_at),
    })
  }),

  demoApi.listScopedDownloadTokens(async ({ params }) => {
    await demoDelay(120)
    return json({
      tokens: downloadLinks.filter(
        (link) => link.artifact_id === String(params.artifact_id),
      ),
    })
  }),

  demoApi.createScopedDownloadToken(async ({ params, request }) => {
    await demoDelay(250)
    const body = await parseBody(request, tokenSchema)
    const persona = getDemoPersonaFromRequest(request)
    const id = uid('dl')
    const link: ArtifactDownloadTokenSummary = {
      id,
      artifact_id: String(params.artifact_id),
      prefix: id.slice(0, 7),
      created_by: persona.userId,
      created_by_email: persona.email,
      created_at: nowEpoch(),
      expires_at: nowEpoch() + (body.ttl_secs ?? DAY),
      is_expired: false,
      is_revoked: false,
      is_used: false,
      single_use: body.single_use ?? false,
    }
    downloadLinks.unshift(link)
    return json({
      id,
      token: `${id}-demo`,
      prefix: link.prefix,
      single_use: link.single_use,
      expires_at: link.expires_at,
      download_url: `/d/${id}-demo`,
    })
  }),

  demoApi.revokeScopedDownloadToken(async ({ params }) => {
    await demoDelay(150)
    const link = downloadLinks.find(
      (each) => each.id === String(params.token_id),
    )
    if (!link) return demoNotFound('Link')
    link.is_revoked = true
    link.revoked_at = nowEpoch()
    return new HttpResponse(null, { status: 204 })
  }),

  demoApi.listLatestInstallLinks(async ({ params }) => {
    await demoDelay(120)
    return json({
      links: latestLinks.filter(
        (link) => link.pipeline_id === String(params.pipeline_id),
      ),
    })
  }),

  demoApi.createLatestInstallLink(
    pipelineOnly('builds:write', 250, async ({ request }, pipelineId) => {
      const body = await parseBody(request, latestSchema)
      const id = uid('lt')
      const link: LatestInstallLink = {
        id,
        pipeline_id: pipelineId,
        project_id:
          demoState.pipelines.find((each) => each.id === pipelineId)
            ?.project_id ?? '',
        platform: body.platform,
        branch: body.branch || null,
        prefix: id.slice(0, 7),
        created_at: nowEpoch(),
        created_by_email: getDemoPersonaFromRequest(request).email,
        last_used_at: null,
        use_count: 0,
      }
      latestLinks = [link, ...latestLinks]
      return json({
        ...link,
        url: `${globalThis.location.origin}/latest/${id}-demo`,
      })
    }),
  ),

  demoApi.deleteLatestInstallLink(async ({ params }) => {
    await demoDelay(150)
    latestLinks = latestLinks.filter(
      (link) => link.id !== String(params.link_id),
    )
    return new HttpResponse(null, { status: 204 })
  }),

  demoApi.listBuildFeedback(async ({ params, request }) => {
    await demoDelay(150)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    return json({ feedback: demoState.buildFeedback[build.id] ?? [] })
  }),

  demoApi.createBuildFeedback(async ({ params, request }) => {
    await demoDelay(300)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    const parsed = noteSchema.safeParse(await request.json())
    if (!parsed.success) return demoError('Write a note first', 'invalid_input')
    const persona = getDemoPersonaFromRequest(request)
    const { screenshot_base64: picture, ...body } = parsed.data
    const note: BuildFeedback = {
      ...body,
      id: uid('feedback-demo'),
      build_id: build.id,
      author_email: persona.email,
      author_name: demoState.users.find((user) => user.id === persona.userId)
        ?.display_name,
      has_screenshot: !!picture,
      created_at: nowEpoch(),
    }
    if (picture) {
      const bytes = Uint8Array.from(
        atob(picture),
        (letter) => letter.codePointAt(0) ?? 0,
      )
      screenshots.set(note.id, new Blob([bytes], { type: 'image/png' }))
    }
    demoState.buildFeedback[build.id] = [
      ...(demoState.buildFeedback[build.id] ?? []),
      note,
    ]
    return json(note, 201)
  }),

  demoApi.getBuildFeedbackScreenshot(async ({ params }) => {
    await demoDelay(150)
    const sent = screenshots.get(String(params.feedback_id))
    return new HttpResponse(sent ?? new Blob([CART]), {
      headers: { 'Content-Type': sent ? 'image/png' : 'image/svg+xml' },
    })
  }),
]
