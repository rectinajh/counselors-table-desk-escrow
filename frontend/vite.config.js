import { defineConfig } from 'vite'
import path from 'node:path'

// GitHub Pages serves under /<repo>/ when using project pages.
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  root: '.',
  base,
  server: { port: 5177, host: true },
  resolve: {
    alias: {
      '@desk': path.resolve(__dirname, '../off-chain/src'),
    },
  },
  // Load VITE_* from repo root .env as well as frontend/.env
  envDir: '..',
})
