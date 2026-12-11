import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  root: '.',
  server: { port: 5177, host: true },
  resolve: {
    alias: {
      '@desk': path.resolve(__dirname, '../off-chain/src'),
    },
  },
  envDir: '..',
})
