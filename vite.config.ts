import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.VITE_BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '英独話ドリル',
        short_name: '英独話',
        description: '1つの話題を長く話せるようになる練習アプリ',
        theme_color: '#2f6f5e',
        background_color: '#fbf8f1',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-app-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
