// Uploads every picture of a folder on its own, not in an archive, so a link
// opens it in the browser. The run's summary lists the links.
import { appendFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DefaultArtifactClient } from '@actions/artifact'

const {
  INPUT_FOLDER: folder = '',
  GITHUB_SERVER_URL: server,
  GITHUB_REPOSITORY: repository,
  GITHUB_RUN_ID: run,
  GITHUB_STEP_SUMMARY: summary = '',
} = process.env
const KEPT_DAYS = 30

/** Most of an upload is spent waiting for GitHub to answer. */
const LANES = 6

const client = new DefaultArtifactClient()
const files = readdirSync(folder).toSorted()
if (files.length === 0) throw new Error(`No pictures in ${folder}`)
const links = new Map()
const left = [...files]
await Promise.all(
  Array.from({ length: LANES }, async () => {
    for (let file = left.shift(); file; file = left.shift()) {
      const { id } = await client.uploadArtifact(
        file,
        [join(folder, file)],
        folder,
        { retentionDays: KEPT_DAYS, skipArchive: true },
      )
      links.set(
        file,
        `${server}/${repository}/actions/runs/${run}/artifacts/${id}`,
      )
    }
  }),
)
for (const file of files) {
  appendFileSync(summary, `- [${file}](${links.get(file)})\n`)
}
