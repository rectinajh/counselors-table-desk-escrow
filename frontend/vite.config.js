import { defineConfig } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import path from 'node:path'

// GitHub Pages serves under /<repo>/ when using project pages.
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  root: '.',
  base,
  server: { port: 5177, host: true },
  // Mesh (cardano-sdk, bip39, blake2b) imports Node built-ins.
  plugins: [nodePolyfills({ include: ['buffer', 'crypto', 'events', 'stream', 'util', 'process'] })],
  resolve: {
    alias: {
      '@desk': path.resolve(__dirname, '../off-chain/src'),
    },
    // off-chain/src is imported directly; resolve its Mesh from this package.
    dedupe: ['@meshsdk/core'],
  },
  build: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  // Load VITE_* from repo root .env as well as frontend/.env
  envDir: '..',
})
