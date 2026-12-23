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
    // Node hangs up on a line it finds idle. WebKit may be asking for the
    // next file on it, and calls that a script that failed. So no line is
    // used twice.
    response.setHeader('connection', 'close')
    response.on('close', () => {
      if (!response.writableFinished) console.error(`${url} was cut short`)
    })
    response.setHeader(
      'content-type',
      TYPES.get(extname(file)) ?? 'application/octet-stream',
    )
    response.end(await readFile(file))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = server.address()
  if (at === null || !(at instanceof Object)) throw new Error('No port')
  const stop = () => {
    server.close()
    server.closeAllConnections()
  }
  return { base: `http://localhost:${at.port}`, stop }
}
