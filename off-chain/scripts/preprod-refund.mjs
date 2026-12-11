#!/usr/bin/env node
/**
 * Owner early-refund of a parking-only (or partial) desk on preprod.
 * Env: RESUME_OPEN_TX, RESUME_TABLE_ID, RESUME_DEADLINE_MS (+ .env.local keys)
 */
import { writeFileSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshWallet, stringToHex } from '@meshsdk/core'
import { DeskEscrowContract, pkhFromAddress } from '../dist/deskEscrow.js'
import { demeterProvider, loadEnv } from './demeter-provider.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const env = loadEnv()
const provider = demeterProvider(env)

function txHashOf(res) {
  if (typeof res === 'string') return res
  if (res?.txHash) return res.txHash
  throw new Error('no txHash')
}

async function waitTx(hash) {
  console.log('submitted', hash)
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 3000))
    try {
      const u = await provider.fetchUTxOs(hash)
      if (u?.length) return
    } catch {
      /* */
    }
    process.stdout.write('.')
  }
  throw new Error('timeout ' + hash)
}

async function main() {
  const owner = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words: env.OWNER_MNEMONIC.trim().split(/\s+/) },
  })
  const seats = [
    env.WEI_ADDRESS,
    env.SHU_ADDRESS,
    env.WU_ADDRESS,
  ]
  const desk = new DeskEscrowContract({ provider, network: 'preprod', wallet: owner })

  let openTx = env.RESUME_OPEN_TX?.trim()
  let tableId = env.RESUME_TABLE_ID?.trim()
  let deadlineMs = Number(env.RESUME_DEADLINE_MS || 0)
  if (!openTx) {
    // No desk to resume: open a parking-only desk, then abort it as owner.
    tableId = `refund-${Date.now()}`
    deadlineMs = Date.now() + 7 * 24 * 3600 * 1000
    const ownerAddress = await owner.getChangeAddress()
    const { built: openBuilt } = await desk.openTable({
      tableId,
      seatAddresses: seats,
      stake: 5_000_000n,
      feeBps: 250,
      feeAddress: ownerAddress,
      oracleAddress: env.ORACLE_ADDRESS,
      ownerAddress,
      deadlineMs,
    })
    openTx = txHashOf(await (await openBuilt.sign()).submit())
    await waitTx(openTx)
    console.log('\nopened parking desk', openTx)
  } else if (!tableId || !deadlineMs) {
    throw new Error('RESUME_OPEN_TX needs RESUME_TABLE_ID and RESUME_DEADLINE_MS')
  }
  const deskUtxo = await desk.getDeskUtxo(openTx)
  if (!deskUtxo) throw new Error('desk utxo missing')
  const feeAddress = await owner.getChangeAddress()
  const current = {
    tableIdHex: stringToHex(tableId),
    seats: seats.map(pkhFromAddress),
    stake: 5_000_000n,
    feeBps: 250,
    feePkh: pkhFromAddress(feeAddress),
    oraclePkh: pkhFromAddress(env.ORACLE_ADDRESS),
    ownerPkh: pkhFromAddress(feeAddress),
    deadlineMs,
    deposited: [false, false, false],
    phase: 'Open',
  }
  const built = await desk.refund(deskUtxo, current, seats)
  const signed = await built.sign()
  const hash = txHashOf(await signed.submit())
  await waitTx(hash)
  console.log('\nrefund ok', hash)

  const evidencePath = resolve(root, 'docs/preprod-evidence.json')
  const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'))
  evidence.transactions = evidence.transactions || {}
  evidence.transactions.refund = hash
  evidence.transactions.explorer = {
    ...(evidence.transactions.explorer || {}),
    refund: `https://preprod.cardanoscan.io/transaction/${hash}`,
  }
  evidence.note =
    'Live DeskEscrow on preprod: open→deposit×3→settle + owner early-refund on a second desk'
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + '\n')
  console.log('Updated', evidencePath)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
