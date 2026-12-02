import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['apple-touch-icon.png', 'icon.svg'],
        manifest: {
          id: '/',
          name: 'BKCode — Offline AI Coding Assistant',
          short_name: 'BKCode',
          description:
            'Installable offline-capable AI coding assistant and autonomous Codex agent workspace.',
          theme_color: '#1C1C1C',
          background_color: '#1C1C1C',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/ws-admin/,
            /^\/wp-admin/,
            /^\/ws-login/,
            /^\/wp-login/,
            /^\/ws-signup/,
            /^\/wp-signup/,
            /^\/ws-activate/,
            /^\/wp-activate/,
            /^\/ws-json/,
            /^\/wp-json/,
            /^\/ws-content/,
            /^\/wp-content/,
            /^\/ws-includes/,
            /^\/wp-includes/,
            /^\/public_html/,
            /^\/apps/,
            /^\/feed/,
            /^\/about/,
            /^\/documentation/,
            /^\/sample-page/,
            /^\/category/,
            /^\/tag/,
            /^\/(readme\.html|license\.txt|sitemap\.xml|robots\.txt)$/,
          ],
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                /^\/(api|ws-admin|wp-admin|ws-login|wp-login|ws-signup|wp-signup|ws-activate|wp-activate|ws-json|wp-json|ws-content|wp-content|ws-includes|wp-includes|public_html|apps|feed|about|documentation|sample-page|category|tag)(\/|$|\.)/.test(
                  url.pathname,
                ),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
