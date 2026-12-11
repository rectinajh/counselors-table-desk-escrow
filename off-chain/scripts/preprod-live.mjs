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

async function waitTx(txHash, hint) {
  console.log(`  submitted ${hint}: ${txHash}`)
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 3000))
    try {
      const u = await provider.fetchUTxOs(txHash)
      if (u?.length) return u
    } catch {
      /* not found yet */
    }
    process.stdout.write('.')
  }
  throw new Error(`timeout waiting for ${txHash}`)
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
  for (const [name, w] of [
    ['wei', wei],
    ['shu', shu],
    ['wu', wu],
    ['oracle', oracle],
    ['owner', owner],
  ]) {
    const L = await lovelaceOf(w)
    console.log(`  ${name.padEnd(7)} ${L}  ${await w.getChangeAddress()}`)
    if (L < 20_000_000n) {
      console.error(`\n${name} needs ≥20 ADA. Fund from faucet wallet, then re-run.`)
      process.exit(2)
    }
  }

  const stake = 5_000_000n
  const feeBps = 250
  const deadlineMs = Date.now() + 7 * 24 * 3600 * 1000

  // Open with owner as payer
  const desk = new DeskEscrowContract({ provider, network, wallet: owner })
  console.log('\nScript', desk.scriptAddress())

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
  const openSigned = await openBuilt.sign()
  const openTx = await openSigned.submit()
  await waitTx(openTx, 'open')
  console.log('\n open ok')

  let deskUtxo = await desk.getDeskUtxo(openTx)
  if (!deskUtxo) throw new Error('desk utxo missing after open')
  let current = datum
  const depositTxs = []

  for (const [seat, wallet, name] of [
    [0, wei, 'wei'],
    [1, shu, 'shu'],
    [2, wu, 'wu'],
  ]) {
    const c = new DeskEscrowContract({ provider, network, wallet })
    const { built, datum: next } = await c.deposit(deskUtxo, current, seat)
    const signed = await built.sign()
    // seat must also sign — MeshWallet.sign should include required if same wallet is seat
    const txHash = await signed.submit()
    depositTxs.push(txHash)
    await waitTx(txHash, `deposit-${name}`)
    deskUtxo = await c.getDeskUtxo(txHash)
    current = next
    console.log(`\n deposit ${name} ok → phase ${current.phase}`)
  }

  // Settle as oracle (oracle must sign; owner pays fees)
  // Build with oracle wallet so oracle signature is present.
  const deskOracle = new DeskEscrowContract({ provider, network, wallet: oracle })
  const settleBuilt = await deskOracle.settle(deskUtxo, current, 0, {
    winnerAddress: seats[0],
    feeAddress,
  })
  const settleSigned = await settleBuilt.sign()
  const settleTx = await settleSigned.submit()
  await waitTx(settleTx, 'settle')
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
    winner: 'Wei',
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
