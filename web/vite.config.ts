import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Gable',
        short_name: 'Gable',
        description: 'Gestión de obra para arquitectos y jefes de obra, con portal para el cliente.',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#F7F5F0',
        theme_color: '#1F3A36',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Las llamadas a Supabase nunca se cachean: los datos dependen de RLS y del usuario.
        navigateFallbackDenylist: [/^\/auth\//],
      },
    }),
  ],
})
