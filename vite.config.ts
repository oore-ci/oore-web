import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin } from 'vite'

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

export default defineConfig({
  plugins: [solid(), preloadFonts(), preloadScriptsOutsideWebKit()],
  optimizeDeps: { exclude: ['@ui-sdk/core'] },
  server: {
    proxy: {
      '/v1': {
        target: process.env.OORED_URL || 'http://127.0.0.1:8787',
        changeOrigin: true,
        ws: true,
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
    rolldownOptions: { output: { chunkFileNames: 'assets/[hash:7].js' } },
  },
})
