#!/usr/bin/env node
/**
 * Live preprod DeskEscrow: open → deposit×3 → settle (oracle).
 * Requires .env.local with DEMETER_API_KEY and WEI/SHU/WU/ORACLE/OWNER mnemonics,
 * each funded with enough tADA (~25 ADA).
 */
import { writeFileSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshWallet } from '@meshsdk/core'
import { DeskEscrowContract, feeOf } from '../dist/deskEscrow.js'
import { demeterProvider, loadEnv } from './demeter-provider.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const env = loadEnv()
const provider = demeterProvider(env)
const network = 'preprod'

function mw(label) {
  const raw = env[`${label}_MNEMONIC`]
  if (!raw) throw new Error(`missing ${label}_MNEMONIC in .env.local`)
  const words = raw.trim().split(/\s+/)
  return new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words },
  })
}

async function lovelaceOf(wallet) {
  try {
    return BigInt(await wallet.getLovelace())
  } catch {
    return 0n
  }
}

/** Mesh BuiltTx.submit() returns the BuiltTx itself (with .txHash), not a string. */
function txHashOf(res) {
  if (typeof res === 'string') return res
  if (res?.txHash && typeof res.txHash === 'string') return res.txHash
  throw new Error(`no txHash in submit result: ${typeof res}`)
}

async function waitTx(txHash, hint) {
  const hash = txHashOf(txHash)
  console.log(`  submitted ${hint}: ${hash}`)
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 3000))
    try {
      const u = await provider.fetchUTxOs(hash)
      if (u?.length) return u
    } catch {
      /* not found yet */
    }
    process.stdout.write('.')
  }
  throw new Error(`timeout waiting for ${hash}`)
}

async function submitBuilt(built, hint) {
  const signed = await built.sign()
  const res = await signed.submit()
  const hash = txHashOf(res)
  await waitTx(hash, hint)
  return hash
}

async function main() {
  const wei = mw('WEI')
  const shu = mw('SHU')
  const wu = mw('WU')
  const oracle = mw('ORACLE')
  const owner = mw('OWNER')

  const seats = [
    await wei.getChangeAddress(),
    await shu.getChangeAddress(),
    await wu.getChangeAddress(),
  ]
  const feeAddress = await owner.getChangeAddress()
  const oracleAddress = await oracle.getChangeAddress()
  const ownerAddress = feeAddress

  console.log('Balances (lovelace):')
  for (const [name, w, min] of [
    ['wei', wei, 8_000_000n],
    ['shu', shu, 8_000_000n],
    ['wu', wu, 8_000_000n],
    ['oracle', oracle, 5_000_000n],
    ['owner', owner, 5_000_000n],
  ]) {
    const L = await lovelaceOf(w)
    console.log(`  ${name.padEnd(7)} ${L}  ${await w.getChangeAddress()}`)
    if (L < min) {
      console.error(`\n${name} needs ≥${min} lovelace. Fund then re-run.`)
      process.exit(2)
    }
  }

  const stake = 5_000_000n
  const feeBps = 250

  const desk = new DeskEscrowContract({ provider, network, wallet: owner })
  console.log('\nScript', desk.scriptAddress())

  let openTx = env.RESUME_OPEN_TX?.trim()
  let current
  let deskUtxo

  if (openTx) {
    console.log('Resuming from open', openTx)
    deskUtxo = await desk.getDeskUtxo(openTx)
    if (!deskUtxo) throw new Error('desk utxo missing for RESUME_OPEN_TX')
    // Reconstruct datum matching on-chain open (must match inline datum exactly).
    const { stringToHex } = await import('@meshsdk/core')
    const { pkhFromAddress } = await import('../dist/deskEscrow.js')
    const tableId = env.RESUME_TABLE_ID?.trim()
    const deadlineMs = Number(env.RESUME_DEADLINE_MS || 0)
    if (!tableId || !deadlineMs) {
      throw new Error('RESUME_OPEN_TX requires RESUME_TABLE_ID and RESUME_DEADLINE_MS')
    }
    current = {
      tableIdHex: stringToHex(tableId),
      seats: [
        pkhFromAddress(seats[0]),
        pkhFromAddress(seats[1]),
        pkhFromAddress(seats[2]),
      ],
      stake,
      feeBps,
      feePkh: pkhFromAddress(feeAddress),
      oraclePkh: pkhFromAddress(oracleAddress),
      ownerPkh: pkhFromAddress(ownerAddress),
      deadlineMs,
      deposited: [false, false, false],
      phase: 'Open',
    }
    console.log(' resume datum ready')
  } else {
    const deadlineMs = Date.now() + 7 * 24 * 3600 * 1000
    const { built: openBuilt, datum } = await desk.openTable({
      tableId: `desk-${Date.now()}`,
      seatAddresses: seats,
      stake,
      feeBps,
      feeAddress,
      oracleAddress,
      ownerAddress,
      deadlineMs,
      parkingLovelace: 3_000_000n,
    })
    openTx = await submitBuilt(openBuilt, 'open')
    console.log('\n open ok')
    deskUtxo = await desk.getDeskUtxo(openTx)
    if (!deskUtxo) throw new Error('desk utxo missing after open')
    current = datum
  }

  const depositTxs = []

  for (const [seat, wallet, name] of [
    [0, wei, 'wei'],
    [1, shu, 'shu'],
    [2, wu, 'wu'],
  ]) {
    const c = new DeskEscrowContract({ provider, network, wallet })
    const { built, datum: next } = await c.deposit(deskUtxo, current, seat)
    const txHash = await submitBuilt(built, `deposit-${name}`)
    depositTxs.push(txHash)
    deskUtxo = await c.getDeskUtxo(txHash)
    if (!deskUtxo) throw new Error(`desk utxo missing after deposit-${name}`)
    current = next
    console.log(`\n deposit ${name} ok → phase ${current.phase}`)
  }

  // Settle as oracle (oracle must sign; pays fees).
  const deskOracle = new DeskEscrowContract({ provider, network, wallet: oracle })
  const settleBuilt = await deskOracle.settle(deskUtxo, current, 0, {
    winnerAddress: seats[0],
    feeAddress,
  })
  const settleTx = await submitBuilt(settleBuilt, 'settle')
  console.log('\n settle ok')

  const pot = stake * 3n
  const fee = feeOf(pot, feeBps)
  const evidencePath = resolve(root, 'docs/preprod-evidence.json')
  const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'))
  evidence.script.scriptAddress = desk.scriptAddress()
  evidence.script.scriptHash = desk.scriptHash()
  evidence.transactions = {
    open: openTx,
    deposit: depositTxs,
    settle: settleTx,
    explorer: {
      open: `https://preprod.cardanoscan.io/transaction/${openTx}`,
      settle: `https://preprod.cardanoscan.io/transaction/${settleTx}`,
    },
  }
  evidence.settlement = {
    winner: 'Stark',
    potLovelace: pot.toString(),
    feeLovelace: fee.toString(),
    winnerPayout: (pot - fee).toString(),
  }
  evidence.fundedAt = new Date().toISOString()
  evidence.note = 'Live DeskEscrow on preprod via Demeter Blockfrost port'
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + '\n')
  console.log('\nUpdated', evidencePath)
  console.log('Settle explorer:', evidence.transactions.explorer.settle)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
