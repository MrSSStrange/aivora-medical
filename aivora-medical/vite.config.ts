import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins: [react(), tailwind()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return
          if (/\/(recharts|d3-[^/]+|@reduxjs|victory-vendor|decimal.js-light|immer|react-redux)\//.test(id))
            return 'charts'
          if (/\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
          if (/\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react'
          if (/\/(date-fns|lucide-react)\//.test(id)) return 'shared'
        },
      },
    },
  },
})
