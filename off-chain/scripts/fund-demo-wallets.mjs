#!/usr/bin/env node
/**
 * Split ~25 ADA from FAUCET_MNEMONIC wallet to wei/shu/wu/oracle/owner.
 * Usage: FAUCET_MNEMONIC="word …" node scripts/fund-demo-wallets.mjs
 * Or put FAUCET_MNEMONIC in repo-root .env.local
 */
import { MeshWallet, Transaction } from '@meshsdk/core'
import { demeterProvider, loadEnv } from './demeter-provider.mjs'

const env = loadEnv()
const provider = demeterProvider(env)
const amount = 25_000_000 // lovelace each

const targets = ['WEI', 'SHU', 'WU', 'ORACLE', 'OWNER'].map((label) => {
  const address = env[`${label}_ADDRESS`]
  if (!address) throw new Error(`missing ${label}_ADDRESS in .env.local`)
  return { label, address }
})

async function main() {
  const raw = env.FAUCET_MNEMONIC
  if (!raw) {
    console.error(
      'Set FAUCET_MNEMONIC in .env.local (24 words for the funded faucet address), then re-run.',
    )
    process.exit(2)
  }
  const words = raw.trim().split(/\s+/)
  const faucet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words },
  })
  const from = await faucet.getChangeAddress()
  console.log('From', from)
  console.log('Balance', await faucet.getLovelace())

  const tx = new Transaction({ initiator: faucet })
  for (const t of targets) {
    tx.sendLovelace(t.address, String(amount))
    console.log(` → ${t.label.padEnd(7)} ${amount}  ${t.address}`)
  }
  const unsigned = await tx.build()
  const signed = await faucet.signTx(unsigned)
  const hash = await faucet.submitTx(signed)
  console.log('submitted', hash)
  console.log(`explorer https://preprod.cardanoscan.io/transaction/${hash}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
