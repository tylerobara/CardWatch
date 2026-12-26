import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'CardWatch', short_name: 'CardWatch',
        description: 'Family gift card tracker',
        theme_color: '#4f46e5', background_color: '#f8fafc',
        display: 'standalone', start_url: '/', scope: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api/') && !url.pathname.includes('/photo'),
            handler: 'NetworkFirst', options: { cacheName: 'api', networkTimeoutSeconds: 4 } },
          { urlPattern: ({ url }) => url.pathname.includes('/photo'),
            handler: 'StaleWhileRevalidate', options: { cacheName: 'photos' } },
        ],
      },
    }),
  ],
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
