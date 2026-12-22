import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin } from 'vite'

/**
 * The text of every page is set in one font file. Asking for it in the page
 * itself saves the wait for the stylesheet that names it.
 */
function preloadFont(): Plugin {
  return {
    name: 'oore:preload-font',
    transformIndexHtml(_html, { bundle }) {
      const font = Object.keys(bundle ?? {}).find((file) =>
        /dm-sans-latin-wght-normal-.*\.woff2$/.test(file),
      )
      return font
        ? [
            {
              tag: 'link',
              injectTo: 'head-prepend',
              attrs: {
                rel: 'preload',
                href: `/${font}`,
                as: 'font',
                type: 'font/woff2',
                crossorigin: true,
              },
            },
          ]
        : []
    },
  }
}

export default defineConfig({
  plugins: [solid(), preloadFont()],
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
  },
})
