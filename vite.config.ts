import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin } from 'vite'

/**
 * Every page is set in one font file. Asking for it in the page itself
 * saves the wait for the stylesheet that names it.
 */
const FONTS = /inter-latin-wght-normal-.*\.woff2$/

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

export default defineConfig({
  plugins: [solid(), preloadFonts()],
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
    // Every browser the es2022 target reaches preloads modules itself.
    modulePreload: { polyfill: false },
    // The entry lists every chunk a page may need. Without names in them
    // that list is 1 kB smaller; the manifest still says which is which.
    rolldownOptions: { output: { chunkFileNames: 'assets/[hash].js' } },
  },
})
