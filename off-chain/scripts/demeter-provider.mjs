import { BlockfrostProvider } from '@meshsdk/core'
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export function loadEnv() {
  const out = { ...process.env }
  for (const name of ['.env.local', '.env']) {
    const p = resolve(root, name)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split(/\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (!m) continue
      let v = m[2].trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1)
      if (out[m[1]] == null || out[m[1]] === '') out[m[1]] = v
    }
  }
  return out
}

/** Mesh BlockfrostProvider pointed at Demeter preprod. */
export function demeterProvider(env = loadEnv()) {
  const key = env.DEMETER_API_KEY
  const base = env.BLOCKFROST_URL || 'https://cardano-preprod.blockfrost-m1.dmtr.host'
  if (!key) throw new Error('DEMETER_API_KEY missing in .env.local')
  const p = new BlockfrostProvider(base)
  p._axiosInstance.defaults.headers.common.project_id = key
  p._axiosInstance.defaults.headers.common['dmtr-api-key'] = key
  p._network = 'preprod'
  return p
}
