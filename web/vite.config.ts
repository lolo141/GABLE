import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// `vite build --mode demo`: versión autocontenida para enseñar la app sin backend
// (cliente de Supabase simulado en memoria, sin service worker, rutas relativas).
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    base: demo ? './' : '/',
    define: demo ? { 'import.meta.env.VITE_DEMO': JSON.stringify('1') } : {},
    resolve: demo
      ? { alias: [{ find: /^(\.\.?\/)+(lib\/)?supabase$/, replacement: fileURLToPath(new URL('./src/demo/supabase.demo.ts', import.meta.url)) }] }
      : {},
    build: {
      ...(demo ? { outDir: 'dist-demo' } : {}),
      // El worker de pdf.js sale como .mjs; se publica como .js para que cualquier servidor lo sirva como JavaScript.
      rollupOptions: { output: { assetFileNames: (a: { names?: string[]; name?: string }) => ((a.names?.[0] ?? a.name ?? '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]') } },
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(demo ? [] : [VitePWA({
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
        workbox: { navigateFallback: '/index.html', navigateFallbackDenylist: [/^\/auth\//] },
      })]),
    ],
  }
})
