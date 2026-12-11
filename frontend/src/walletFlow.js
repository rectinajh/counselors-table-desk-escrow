/**
 * Real preprod DeskEscrow with a CIP-30 browser wallet.
 *
 * "Solo judge table": the connected wallet holds all three seats, the oracle,
 * the owner and the fee address, so one person can run open → deposit×3 →
 * settle end to end. Every step is a real transaction the wallet signs; the
 * validator checks the same signatures it would for three different players.
 * Loaded lazily so the simulated demo never pulls in Mesh.
 */
import { BlockfrostProvider } from '@meshsdk/core'
import { DeskEscrowContract, walletChangeAddress } from '@desk/deskEscrow.ts'

export const WALLET_STAKE = 5_000_000n
export const WALLET_FEE_BPS = 250
const PARKING = 2_000_000n

function demeterProvider(base, key, { proxy = false } = {}) {
  // Proxy mode: nginx injects the real Demeter/Blockfrost key; browser never sees it.
  if (!proxy && !key) throw new Error('Paste a Demeter / Blockfrost preprod key first')
  const p = new BlockfrostProvider(base.replace(/\/$/, ''))
  if (key) {
    p._axiosInstance.defaults.headers.common.project_id = key
    p._axiosInstance.defaults.headers.common['dmtr-api-key'] = key
  }
  p._network = 'preprod'
  return p
}

function txHashOf(built) {
  if (typeof built === 'string') return built
  if (typeof built?.txHash === 'string') return built.txHash
  throw new Error('submit returned no tx hash')
}

export async function connectWallet(walletId, { base, key, proxy = false }) {
  const api = await window.cardano[walletId].enable()
  const networkId = await api.getNetworkId()
  if (networkId !== 0) throw new Error('Switch the wallet to a testnet (preprod) and reconnect')
  const provider = demeterProvider(base, key, { proxy })
  const contract = new DeskEscrowContract({ provider, network: 'preprod', wallet: api })
  const address = await walletChangeAddress(api)
  return { api, provider, contract, address }
}

export async function walletLovelace(session) {
  const utxos = await session.provider.fetchAddressUTxOs(session.address)
  return utxos.reduce(
    (s, u) => s + BigInt(u.output.amount.find((a) => a.unit === 'lovelace')?.quantity || '0'),
    0n,
  )
}

async function signAndSubmit(built) {
  const signed = await built.sign()
  return txHashOf(await signed.submit())
}

async function waitForDesk(session, txHash, onTick) {
  for (let i = 0; i < 80; i++) {
    const utxo = await session.contract.getDeskUtxo(txHash).catch(() => undefined)
    if (utxo) return utxo
    onTick?.(i)
    await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error(`timed out waiting for ${txHash} on preprod`)
}

async function waitForTx(session, txHash, onTick) {
  for (let i = 0; i < 80; i++) {
    const found = await session.provider.fetchUTxOs(txHash).catch(() => [])
    if (found?.length) return
    onTick?.(i)
    await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error(`timed out waiting for ${txHash} on preprod`)
}

/** Open a table where the connected wallet holds every role. */
export async function openSoloTable(session, onTick) {
  const me = session.address
  const { built, datum } = await session.contract.openTable({
    tableId: `judge-${Date.now()}`,
    seatAddresses: [me, me, me],
    stake: WALLET_STAKE,
    feeBps: WALLET_FEE_BPS,
    feeAddress: me,
    oracleAddress: me,
    ownerAddress: me,
    deadlineMs: Date.now() + 24 * 3600 * 1000,
    parkingLovelace: PARKING,
  })
  const txHash = await signAndSubmit(built)
  const deskUtxo = await waitForDesk(session, txHash, onTick)
  return { txHash, deskUtxo, datum }
}

export async function depositSeat(session, desk, seat, onTick) {
  const { built, datum } = await session.contract.deposit(desk.deskUtxo, desk.datum, seat)
  const txHash = await signAndSubmit(built)
  const deskUtxo = await waitForDesk(session, txHash, onTick)
  return { txHash, deskUtxo, datum }
}

export async function settleTable(session, desk, winner, onTick) {
  const built = await session.contract.settle(desk.deskUtxo, desk.datum, winner, {
    winnerAddress: session.address,
    feeAddress: session.address,
  })
  const txHash = await signAndSubmit(built)
  await waitForTx(session, txHash, onTick)
  return { txHash }
}

export function scriptAddressOf(session) {
  return session.contract.scriptAddress()
}
