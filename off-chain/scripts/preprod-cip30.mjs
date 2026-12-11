#!/usr/bin/env node
/**
 * Solo judge table on preprod through a strict CIP-30 interface.
 *
 * Wraps a mnemonic MeshWallet in an object that only exposes the CIP-30 calls a
 * browser wallet (Lace, Eternl, …) answers: hex change address, CBOR UTxOs, and
 * signTx returning a witness set. Mesh's TxBuilder treats it exactly like a
 * browser extension, so this exercises the same path as the frontend's
 * "Real preprod" panel: open → deposit×3 → settle, one wallet in every role.
 *
 * Requires .env.local with DEMETER_API_KEY and ORACLE_MNEMONIC (≥ 22 tADA).
 */
import { writeFileSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshWallet } from '@meshsdk/core'
import { DeskEscrowContract, walletChangeAddress } from '../dist/deskEscrow.js'
import { demeterProvider, loadEnv } from './demeter-provider.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const env = loadEnv()
const provider = demeterProvider(env)

function cip30FromMesh(mesh) {
  return {
    getNetworkId: () => mesh.getNetworkId(),
    getChangeAddress: () => mesh.getChangeAddressHex(),
    getUtxos: () => mesh.getUtxosHex(),
    getCollateral: () => mesh.getCollateralHex(),
    signTx: (tx, partialSign) => mesh.signTx(tx, partialSign, false),
  }
}

async function waitFor(fetch, hint) {
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 3000))
    const got = await fetch().catch(() => undefined)
    if (got) return got
    process.stdout.write('.')
  }
  throw new Error(`timeout waiting for ${hint}`)
}

async function main() {
  const raw = env.ORACLE_MNEMONIC
  if (!raw) throw new Error('missing ORACLE_MNEMONIC in .env.local')
  const mesh = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words: raw.trim().split(/\s+/) },
  })
  const api = cip30FromMesh(mesh)
  const me = await walletChangeAddress(api)
  console.log('CIP-30 change address (hex → bech32):', me)
  console.log('Balance:', await mesh.getLovelace(), 'lovelace')

  const desk = new DeskEscrowContract({ provider, network: 'preprod', wallet: api })
  const submit = async (built, hint) => {
    const signed = await built.sign()
    const { txHash } = await signed.submit()
    console.log(`\n  ${hint}: ${txHash}`)
    return txHash
  }

  let { built, datum } = await desk.openTable({
    tableId: `judge-${Date.now()}`,
    seatAddresses: [me, me, me],
    stake: 5_000_000n,
    feeBps: 250,
    feeAddress: me,
    oracleAddress: me,
    ownerAddress: me,
    deadlineMs: Date.now() + 24 * 3600 * 1000,
  })
  const open = await submit(built, 'open')
  let utxo = await waitFor(() => desk.getDeskUtxo(open), 'open')

  const deposits = []
  for (const seat of [0, 1, 2]) {
    const step = await desk.deposit(utxo, datum, seat)
    datum = step.datum
    const tx = await submit(step.built, `deposit seat ${seat}`)
    deposits.push(tx)
    utxo = await waitFor(() => desk.getDeskUtxo(tx), `deposit ${seat}`)
  }
  if (datum.phase !== 'Seated') throw new Error(`expected Seated, got ${datum.phase}`)

  const settleBuilt = await desk.settle(utxo, datum, 0, { winnerAddress: me, feeAddress: me })
  const settle = await submit(settleBuilt, 'settle')
  await waitFor(async () => ((await provider.fetchUTxOs(settle))?.length ? true : undefined), 'settle')

  const evidencePath = resolve(root, 'docs/preprod-evidence.json')
  const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'))
  evidence.cip30SoloTable = {
    note: 'One wallet in every role, driven through a strict CIP-30 interface (same path as the frontend wallet panel)',
    wallet: me,
    open,
    deposit: deposits,
    settle,
    explorer: `https://preprod.cardanoscan.io/transaction/${settle}`,
    at: new Date().toISOString(),
  }
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + '\n')
  console.log('\nUpdated', evidencePath)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
