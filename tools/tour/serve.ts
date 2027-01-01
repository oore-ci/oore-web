// Serves a build to a browser on this machine.
import { existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const TYPES = new Map([
  ['.css', 'text/css'],
  ['.html', 'text/html'],
  ['.js', 'text/javascript'],
  ['.json', 'application/json'],
  ['.svg', 'image/svg+xml'],
  ['.woff2', 'font/woff2'],
])

/** Serves a build as a single page app and resolves its address. */
export async function serve(dist: string) {
  const server = createServer(async ({ url = '/' }, response) => {
    const { pathname } = new URL(url, 'http://localhost')
    const wanted = join(dist, normalize(pathname))
    const file =
      existsSync(wanted) && statSync(wanted).isFile()
        ? wanted
        : join(dist, 'index.html')
    response.setHeader(
      'content-type',
      TYPES.get(extname(file)) ?? 'application/octet-stream',
    )
    // As Oore's own server does: the name of an asset changes with what is in it.
    if (pathname.startsWith('/assets/') && file === wanted) {
      response.setHeader('cache-control', 'public, max-age=31536000, immutable')
    }
    response.end(await readFile(file))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = server.address()
  if (at === null || !(at instanceof Object)) throw new Error('No port')
  return { base: `http://localhost:${at.port}`, stop: () => server.close() }
}
