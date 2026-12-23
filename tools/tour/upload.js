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

const client = new DefaultArtifactClient()
for (const file of readdirSync(folder).toSorted()) {
  const { id } = await client.uploadArtifact(
    file,
    [join(folder, file)],
    folder,
    { retentionDays: KEPT_DAYS, skipArchive: true },
  )
  const link = `${server}/${repository}/actions/runs/${run}/artifacts/${id}`
  appendFileSync(summary, `- [${file}](${link})\n`)
}
