// One release: where it stands in its store, what comes next, what the
// store said, and everything that happened to it.
import type { ReleaseDetailResponse } from '@oore/client/models'
import {
  getReleaseOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import {
  appOf,
  historyReason,
  historyTitle,
  isStaged,
  moveLine,
  nameOf,
  nextInLine,
  phasedFacts,
  percent,
  placeOf,
  releaseSays,
  replacedBy,
  schedule,
  stopsOf,
  storeSaid,
  versionLabel,
} from '../data/releases'
import { testflightEnds } from '../data/testflight-expiry'
import { submissionFact } from '../data/submission'
import { moment, nowSeconds } from '../data/time'
import {
  Log,
  Page,
  Row,
  Section,
  Track,
  When,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { ReleaseHealth } from './release-crashes'
import { DetailRoute } from './detail-route'
import { useReleaseActs } from './release-acts'
import { Person } from './person'
import { ReleaseNotes } from './release-notes'
import { ReleaseUse } from './version-use'
import { usePromotion } from './release-promote'
import { joinMeta } from '../data/words'
import { consoleOf } from '../data/release-decisions'

/** The same as the app's own list asks for, so it is asked once. */
const MOST = 200

function ReleasePage(props: { detail: ReleaseDetailResponse }) {
  const release = () => props.detail.release
  const acts = useReleaseActs()
  const people = usePeople()
  const who = (email: string | null | undefined) =>
    email ? people.named(email) : 'Oore'

  const crumbs = (): Array<Crumb> => [
    { title: 'Releases', href: links.releases() },
  ]
  const facts = (): Array<Fact> => {
    const now = release()
    const build = now.build_id ? links.build(now.build_id) : undefined
    const plan = schedule(now)
    const ends = testflightEnds(now)
    const submits = submissionFact(now)
    return [
      { label: 'Version', value: versionLabel(now) },
      { label: 'Goes to', value: placeOf(now) },
      { label: 'Sent', value: <When at={now.created_at} /> },
      ...(isStaged(now) && plan ? [{ label: 'Schedule', value: plan }] : []),
      ...(submits ? [{ label: 'To App Review', value: submits }] : []),
