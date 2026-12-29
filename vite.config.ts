import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin, type Rolldown } from 'vite'

/**
 * Every page is set in one font file. Asking for it in the page itself
 * saves the wait for the stylesheet that names it.
 */
const FONTS = /dm-sans-latin-wght-normal-.*\.woff2$/

function preloadFonts(): Plugin {
  return {
    name: 'oore:preload-fonts',
    transformIndexHtml(_html, { bundle }) {
      return Object.keys(bundle ?? {})
        .filter((file) => FONTS.test(file))
        .map((file) => ({
          tag: 'link',
          injectTo: 'head-prepend',
          attrs: {
            rel: 'preload',
            href: `/${file}`,
            as: 'font',
            type: 'font/woff2',
            crossorigin: true,
          },
        }))
    },
  }
}

/**
 * Safari keeps a preload that was cut short, by a reload or a lost network,
 * and answers every later import of that file with the failure until the
 * browser is closed (https://bugs.webkit.org/show_bug.cgi?id=270357). So
 * WebKit is asked for no script ahead of time; the others still are.
 */
function preloadScriptsOutsideWebKit(): Plugin {
  const others = `navigator.vendor!=='Apple Computer, Inc.'`
  const asks = '__VITE_IS_MODERN__ && deps'
  const link = /\s*<link rel="modulepreload" crossorigin href="([^"]+)">/g
  return {
    name: 'oore:preload-scripts-outside-webkit',
    apply: 'build',
    transform(code, id) {
      if (id !== '\0vite/preload-helper.js') return undefined
      if (!code.includes(asks)) this.error('Vite preloads another way now')
      return { code: code.replace(asks, `${others} && ${asks}`), map: null }
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const files = Array.from(html.matchAll(link), ([, file]) => file)
        if (files.length === 0) return html
        const ask = `if(${others})for(const f of ${JSON.stringify(files)}){const l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=f;document.head.append(l)}`
        return html
          .replace(link, '')
          .replace(
            '<script type="module"',
            `<script>${ask}</script>\n    <script type="module"`,
          )
      },
    },
  }
}

/**
 * Left alone, the bundler makes a file for every set of pages that share
 * something: 250 files, of which a first visit to Home asks for 150, six at a
 * time over HTTP/1.1. These groups join what is always asked for together. The
 * first group a file fits, with all it imports, is the one it is in.
 */
const LIBRARY = /node_modules/
const groups: Array<Rolldown.CodeSplittingGroup> = [
  // Libraries stand apart from our own code, so that an update of the app
  // leaves them in the browser's cache.
  { name: 'first-libraries', tags: ['$initial'], test: LIBRARY },
  // The entry holds the name of every page's file and so changes with each of
  // them. `main`, `app` and `shell` stay out of here: what other files import
  // from the entry would make all of them change too.
  {
    name: 'first',
    tags: ['$initial'],
    test: /src\/(data|kit)\/|src\/shell\/(places|place-icons|wordmark)\.tsx?$|preload-helper/,
  },
  // Used by so many parts that every page with the sidebar needs them.
  { name: 'libraries', test: LIBRARY, minShareCount: 10 },
  // Libraries load a few files of their own late. What those need may not sit
  // with our code, or the libraries above would change with it.
  {
    name: 'shared-libraries',
    test: LIBRARY,
    minShareCount: 2,
    entriesAware: true,
  },
  // What a page without the sidebar asks for as well, such as signing in.
  { name: 'frame', test: /src\/shell\/frame\.tsx$/ },
  // The parts of the sidebar and the bar, which come after the first paint.
  {
    name: 'shell',
    test: /src\/shell\/(approvals-count|bell|builds-count|crumbs|oores|person|pin-here|search|settings-group|side-choices|side-lists|side-toggle)\.tsx$/,
  },
  // The rest that pages share, by which pages share it. A set under this many
  // bytes, before minifying, joins the one most like it: some page then gets
  // a little code it does not use, in place of one more request.
  {
    name: 'shared',
    minShareCount: 2,
    entriesAware: true,
    entriesAwareMergeThreshold: 5_000,
  },
]

export default defineConfig({
  plugins: [solid(), preloadFonts(), preloadScriptsOutsideWebKit()],
  optimizeDeps: { exclude: ['@ui-sdk/core'] },
  server: {
    proxy: {
      '/v1': {
        target: process.env.OORED_URL || 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2022',
    manifest: true,
    cssCodeSplit: false,
    // A font written into the stylesheet is downloaded by everyone, used or not.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    // Every browser the es2022 target reaches preloads modules itself.
    modulePreload: { polyfill: false },
    // The entry lists every chunk a page may need. Without names in them
    // that list is 1 kB smaller; the manifest still says which is which.
    // Seven letters are the fewest this many chunks may have.
    rolldownOptions: {
      output: {
        chunkFileNames: 'assets/[hash:7].js',
        codeSplitting: { groups },
      },
    },
  },
})
