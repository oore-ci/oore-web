// TEMPORARY: signs in and opens one page, over and over, in builds of several
// commits by turns, and writes down each one whose code was cut off.
import { webkit, type Page } from 'playwright-core'
import { serve } from '../tour/serve.ts'
import { done, settled, watch } from './settled.ts'

const [rounds, ...dists] = process.argv.slice(2)
const FIRST = ['/', '/health', '/apps', '/builds', '/releases', '/settings/users']
const sites = await Promise.all(dists.map((dist) => serve(dist)))
const count = dists.map(() => ({ opened: 0, failed: 0, other: 0 }))
for (let round = 0; round < Number(rounds); round += 1) {
  for (const [at, { base }] of sites.entries()) {
    const browser = await webkit.launch()
    await Promise.all(
      FIRST.map(async (path, lane) => {
        const size = lane % 2 ? { width: 390, height: 844 } : { width: 1280, height: 720 }
        const context = await browser.newContext({ viewport: size })
        context.setDefaultTimeout(8000)
        const page: Page = await context.newPage()
        const log: Array<string> = []
        const start = Date.now()
        const say = (text: string) => log.push(`${Date.now() - start} ${text}`)
        let bad = false
        page.on('request', (r) => say(`> ${r.url().slice(base.length)}`))
        page.on('requestfinished', (r) => say(`ok ${r.url().slice(base.length)}`))
        page.on('requestfailed', (r) => say(`LOST ${r.url().slice(base.length)} ${r.failure()?.errorText}`))
        page.on('framenavigated', (f) => say(`NAV ${f.url()}`))
        page.on('domcontentloaded', () => say('DCL'))
        page.on('pageerror', (e) => {
          bad ||= e.message.includes('module script')
          say(`ERROR ${e.message}`)
        })
        try {
          await watch(page)
          await page.goto(`${base}/login`)
          await page.getByRole('button', { name: 'Sign in' }).first().click()
          await page.waitForURL((url) => url.pathname !== '/login')
          await done(page)
          say('--- visit')
          await page.goto(base + path).catch((e: Error) => {
            say(`GOTO ${e.message.split('\n')[0]}`)
            return page.goto(base + path)
          })
          await page.locator(':is(.page, .list, .empty):visible').first().waitFor()
          await settled(page)
          await done(page)
        } catch (e) {
          count[at].other += 1
          say(`GAVE UP ${(e as Error).message.split('\n')[0]}`)
        }
        count[at].opened += 1
        if (bad) {
          count[at].failed += 1
          console.log(`== ${dists[at]} round ${round} ${path}\n${log.join('\n')}`)
        }
        await context.close()
      }),
    )
    await browser.close()
  }
}
for (const [at, dist] of dists.entries()) console.log('RESULT', dist, JSON.stringify(count[at]))
process.exit(0)
