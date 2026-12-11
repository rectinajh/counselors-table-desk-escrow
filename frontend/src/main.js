/**
 * DeskEscrow frontend — Ice & Fire narrative (aligned with Celo strip)
 * + full flow demo + Live preprod.
 */
import {
  DEMO_PLIES,
  applyPly,
  openingPieces,
  renderBoardSvg,
  SEAT as BOARD_SEAT,
} from './board.js'

const SEAT_LABELS = ['Stark', 'Lannister', 'Targaryen']
const SEAT_CSS = ['stark', 'lannister', 'targaryen']
const STAKE = 5_000_000n
const FEE_BPS = 250
const SCRIPT_ADDRESS =
  'addr_test1wqy7cw72ptkk204lwvzx4h3xt45k4w6yqvds2wzcu0yds3g27sz8k'
const SCRIPT_HASH = '102e493a1e1fb3fdd026963e3be7390e80af41b3b4400250b47533d0'
const DEFAULT_BASE =
  import.meta.env.VITE_BLOCKFROST_URL ||
  'https://cardano-preprod.blockfrost-m1.dmtr.host'
/** Hosted demo: chain reads/submits go through our nginx proxy (key stays on server). */
const PROVIDER_PROXY =
  import.meta.env.VITE_PROVIDER_PROXY === '1' ||
  String(DEFAULT_BASE).includes('/desk-bf')
const EVIDENCE = {
  open: '261608306478df33d1f7fc5b61d8319f9668b718938f6efd7dc3ee532fb50923',
  settle: 'cb0ae393c4dc935458a221659b4672c5340f2da8716c19d4020633813ae4c77c',
  refund: 'dc935489cc9af3b278af3f204e15403fb0f1ddb6ba1cc91ab22fa093e79ed3f8',
}

function feeOf(pot, feeBps) {
  return (pot * BigInt(feeBps)) / 10_000n
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

const state = {
  step: 'open',
  deposited: [false, false, false],
  winner: null,
  log: [],
  scriptAddress: SCRIPT_ADDRESS,
  providerKey: import.meta.env.VITE_DEMETER_API_KEY || '',
  providerBase: DEFAULT_BASE,
  providerProxy: PROVIDER_PROXY,
  showProviderAdvanced: !PROVIDER_PROXY,
  demoRunning: false,
  board: {
    pieces: openingPieces(),
    eliminated: [false, false, false],
    lastId: null,
    lastFrom: null,
    checked: [false, false, false],
    overlay: null,
  },
  live: {
    status: 'idle',
    health: null,
    utxos: null,
    openTx: null,
    settleTx: null,
    error: null,
  },
  wallet: {
    choice: '',
    session: null,
    address: '',
    lovelace: null,
    desk: null,
    txs: [],
    busy: '',
    error: null,
  },
}

/** CIP-30 wallets injected into window.cardano (Lace, Eternl, Nami, …). */
function installedWallets() {
  const c = window.cardano
  if (!c) return []
  return Object.entries(c)
    .filter(([, w]) => w && typeof w.enable === 'function' && w.apiVersion)
    .map(([id, w]) => ({ id, name: w.name || id }))
}

let walletFlow = null
async function loadWalletFlow() {
  walletFlow ??= await import('./walletFlow.js')
  return walletFlow
}

function cardanoscan(txHash) {
  return `https://preprod.cardanoscan.io/transaction/${txHash}`
}

async function walletStep(label, run) {
  const W = state.wallet
  if (W.busy) return
  W.busy = label
  W.error = null
  render()
  try {
    await run()
  } catch (e) {
    W.error = e?.info || e?.message || String(e)
    push(`Wallet · ${label} failed: ${W.error}`)
  } finally {
    W.busy = ''
    render()
  }
}

function recordTx(label, txHash) {
  state.wallet.txs.push({ label, txHash })
  push(`Wallet · ${label} confirmed on preprod · ${cardanoscan(txHash)}`)
}

function waitingTick(label) {
  return (i) => {
    state.wallet.busy = `${label} · waiting for preprod block${'.'.repeat((i % 3) + 1)}`
    render()
  }
}

function walletConnect() {
  return walletStep('Connecting wallet', async () => {
    const wf = await loadWalletFlow()
    const choice = state.wallet.choice || installedWallets()[0]?.id
    if (!choice) throw new Error('No CIP-30 wallet found. Install Lace or Eternl and switch it to preprod.')
    const session = await wf.connectWallet(choice, {
      base: state.providerBase,
      key: state.providerKey.trim(),
      proxy: state.providerProxy,
    })
    state.wallet.session = session
    state.wallet.address = session.address
    state.wallet.lovelace = await wf.walletLovelace(session).catch(() => null)
    push(`Wallet · connected ${choice} · ${session.address.slice(0, 20)}…`)
  })
}

function walletOpen() {
  return walletStep('Open table', async () => {
    const wf = await loadWalletFlow()
    state.wallet.busy = 'Open table · sign in your wallet'
    render()
    const desk = await wf.openSoloTable(state.wallet.session, waitingTick('Open table'))
    state.wallet.desk = desk
    state.wallet.txs = []
    state.deposited = [false, false, false]
    state.winner = null
    state.step = 'bet'
    resetBoard()
    recordTx('Open', desk.txHash)
  })
}

function walletDeposit(seat) {
  return walletStep(`Deposit ${SEAT_LABELS[seat]}`, async () => {
    const wf = await loadWalletFlow()
    state.wallet.busy = `Deposit ${SEAT_LABELS[seat]} · sign in your wallet`
    render()
    const W = state.wallet
    W.desk = await wf.depositSeat(W.session, W.desk, seat, waitingTick(`Deposit ${SEAT_LABELS[seat]}`))
    state.deposited[seat] = true
    recordTx(`Deposit ${SEAT_LABELS[seat]}`, W.desk.txHash)
    if (W.desk.datum.phase === 'Seated') {
      state.step = 'live'
      state.board.overlay = 'ESCROW LOCKED'
      push('Wallet · desk is Seated on preprod · 15 ADA locked')
    }
  })
}

function walletSettle() {
  return walletStep('Settle', async () => {
    const wf = await loadWalletFlow()
    if (state.winner == null) await playBoardDemo()
    state.wallet.busy = 'Settle · sign as oracle in your wallet'
    render()
    const W = state.wallet
    const { txHash } = await wf.settleTable(W.session, W.desk, state.winner ?? 0, waitingTick('Settle'))
    W.desk = { ...W.desk, datum: { ...W.desk.datum, phase: 'Closed' } }
    recordTx('Settle', txHash)
    settle(txHash)
    W.lovelace = await wf.walletLovelace(W.session).catch(() => W.lovelace)
  })
}

function pot() {
  return STAKE * 3n
}

function push(msg) {
  state.log.unshift(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)
  render()
}

function phase() {
  if (state.winner != null) return 'settled'
  if (state.deposited.every(Boolean)) return 'seated'
  return 'open'
}

function resetBoard() {
  state.board = {
    pieces: openingPieces(),
    eliminated: [false, false, false],
    lastId: null,
    lastFrom: null,
    checked: [false, false, false],
    overlay: null,
  }
}

function openTable() {
  if (state.demoRunning) return
  state.deposited = [false, false, false]
  state.winner = null
  state.step = 'bet'
  resetBoard()
  push('Opened table · Stark / Lannister / Targaryen · stake 5 ADA · fee 2.5%')
}

function deposit(seat) {
  if (state.demoRunning) return
  if (state.deposited[seat]) return
  state.deposited[seat] = true
  const n = state.deposited.filter(Boolean).length
  push(`${SEAT_LABELS[seat]} deposits 5 ADA (${n}/3)`)
  if (n === 3) {
    state.step = 'live'
    state.board.overlay = 'ESCROW LOCKED'
    push('All houses locked on Cardano · Ice & Fire board may start off-chain')
  }
  render()
}

function applyBoardPly(ply) {
  if (ply.move) {
    const cur = state.board.pieces.find((p) => p.id === ply.move.id)
    state.board.lastFrom = cur?.node ?? null
  } else {
    state.board.lastFrom = null
  }
  state.board.pieces = applyPly(state.board.pieces, ply)
  if (ply.lastId) state.board.lastId = ply.lastId
  if (ply.eliminated) state.board.eliminated = ply.eliminated
  if (ply.checked) state.board.checked = ply.checked
  if (ply.overlay != null) state.board.overlay = ply.overlay
  if (ply.winner != null) {
    state.winner = ply.winner
    state.step = 'settle'
  }
}

async function playBoardDemo() {
  if (!state.deposited.every(Boolean) || state.winner != null) return
  state.step = 'live'
  state.board.overlay = null
  for (const ply of DEMO_PLIES) {
    applyBoardPly(ply)
    push(`Board · ${ply.msg}`)
    await sleep(900)
  }
}

function settle(settleTx = EVIDENCE.settle) {
  if (state.winner == null) return
  const fee = feeOf(pot(), FEE_BPS)
  const payout = pot() - fee
  state.step = 'done'
  state.board.overlay = `${BOARD_SEAT[state.winner]} wins · rake`
  push(
    `Settle · ${SEAT_LABELS[state.winner]} receives ${payout} lovelace · platform fee ${fee} (${FEE_BPS} bps)`,
  )
  push('Oracle signs Settle { winner } — ContractsLibrary is_authorized(VerificationKey)')
  push(`Live settle: ${cardanoscan(settleTx)}`)
}

/** One-click: open → deposit×3 → animated board → settle + rake. */
async function runFullDemo() {
  if (state.demoRunning) return
  state.demoRunning = true
  state.deposited = [false, false, false]
  state.winner = null
  state.step = 'open'
  resetBoard()
  state.log = []
  render()
  push('▶ Full demo · who gets paid when a house falls?')

  state.step = 'bet'
  push('1/5 Open DeskEscrow on Cardano (parking UTxO + datum)')
  await sleep(500)

  for (let i = 0; i < 3; i++) {
    state.deposited[i] = true
    push(`2/5 House ${SEAT_LABELS[i]} locks 5 ADA · Deposit { seat: ${i} }`)
    render()
    await sleep(450)
  }
  state.step = 'live'
  state.board.overlay = 'ESCROW LOCKED'
  push('3/5 Phase Seated · pot 15 ADA · board stays off-chain')
  render()
  await sleep(700)
  state.board.overlay = null

  push('4/5 Ice & Fire match (Stark · Lannister · Targaryen) — moves never touch the chain')
  for (const ply of DEMO_PLIES) {
    applyBoardPly(ply)
    push(`   · ${ply.msg}`)
    await sleep(850)
  }

  settle()
  push('5/5 On-chain settle + rake · escrow instead of “trust me, send ADA”')
  state.demoRunning = false
  render()
}

function providerReady() {
  return state.providerProxy || !!state.providerKey.trim()
}

async function demeterFetch(path) {
  if (!providerReady()) throw new Error('Paste a Demeter / Blockfrost project key first')
  const key = state.providerKey.trim()
  const base = state.providerBase.replace(/\/$/, '')
  const url = `${base}/api/v0${path}`
  const headers = {}
  if (key) {
    headers.project_id = key
    headers['dmtr-api-key'] = key
  }
  const res = await fetch(url, { headers })
  const text = await res.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  if (!res.ok) {
    const msg = body?.message || body?.error || res.statusText
    throw new Error(`${res.status} ${msg}`)
  }
  return body
}

async function connectPreprod() {
  state.live.status = 'loading'
  state.live.error = null
  render()
  try {
    let health = null
    try {
      const base = state.providerBase.replace(/\/$/, '')
      const key = state.providerKey.trim()
      const headers = {}
      if (key) {
        headers.project_id = key
        headers['dmtr-api-key'] = key
      }
      const h = await fetch(`${base}/health`, { headers })
      health = await h.json().catch(() => ({ ok: h.ok }))
    } catch {
      health = { probed: true }
    }
    const utxos = await demeterFetch(`/addresses/${SCRIPT_ADDRESS}/utxos`).catch((e) => {
      if (String(e.message).includes('404')) return []
      throw e
    })
    const openTx = await demeterFetch(`/txs/${EVIDENCE.open}`)
    const settleTx = await demeterFetch(`/txs/${EVIDENCE.settle}`)
    state.live = {
      status: 'ok',
      health,
      utxos,
      openTx,
      settleTx,
      error: null,
    }
    const locked = (utxos || []).reduce((s, u) => {
      const q = u.amount?.find((a) => a.unit === 'lovelace')?.quantity || '0'
      return s + BigInt(q)
    }, 0n)
    push(
      `Live preprod OK · script UTxOs ${(utxos || []).length} · locked ${locked} lovelace · settle block ${settleTx.block_height}`,
    )
  } catch (e) {
    state.live.status = 'error'
    state.live.error = e.message || String(e)
    push(`Live preprod error: ${state.live.error}`)
  }
  render()
}

function renderLivePanel() {
  const L = state.live
  const locked =
    L.utxos?.reduce((s, u) => {
      const q = u.amount?.find((a) => a.unit === 'lovelace')?.quantity || '0'
      return s + BigInt(q)
    }, 0n) ?? null
  const advanced = state.showProviderAdvanced
  return `
    <section class="panel live">
      <h2>Live preprod</h2>
      <p class="note">
        ${
          state.providerProxy
            ? `Cardano <strong>preprod</strong> via server proxy — no project key in the browser.
               <button type="button" class="linkish" id="toggle-provider">Custom provider…</button>`
            : `Cardano <strong>preprod</strong> via Demeter / Blockfrost key
               (<code>VITE_DEMETER_API_KEY</code> or paste).`
        }
      </p>
      ${
        advanced
          ? `<div class="row">
        <input id="prov-base" style="flex:1;min-width:220px" value="${state.providerBase}"
          placeholder="Blockfrost base URL" />
      </div>
      <div class="row">
        <input id="prov-key" style="flex:1;min-width:220px" type="password"
          value="${state.providerKey}" placeholder="project_id / dmtr-api-key" />
        <button id="connect">Connect preprod</button>
      </div>`
          : `<div class="row">
        <button id="connect">${L.status === 'ok' ? 'Refresh chain' : 'Connect preprod'}</button>
      </div>`
      }
      <p class="note">
        Script <code>${SCRIPT_ADDRESS}</code><br/>
        Hash <code>${SCRIPT_HASH}</code>
      </p>
      ${
        L.status === 'ok'
          ? `<p class="ok">Connected · desk UTxOs ${L.utxos?.length ?? 0}${
              locked != null ? ` · ${locked} lovelace locked` : ''
            } · open h=${L.openTx?.block_height} · settle h=${L.settleTx?.block_height}</p>
             <p class="note">
               <a class="link" target="_blank" rel="noreferrer"
                 href="https://preprod.cardanoscan.io/transaction/${EVIDENCE.open}">Open</a>
               ·
               <a class="link" target="_blank" rel="noreferrer"
                 href="https://preprod.cardanoscan.io/transaction/${EVIDENCE.settle}">Settle</a>
               ·
               <a class="link" target="_blank" rel="noreferrer"
                 href="https://preprod.cardanoscan.io/transaction/${EVIDENCE.refund}">Refund</a>
               ·
               <a class="link" target="_blank" rel="noreferrer"
                 href="https://preprod.cardanoscan.io/address/${SCRIPT_ADDRESS}">Script</a>
             </p>`
          : L.status === 'loading'
            ? `<p class="note">Querying preprod…</p>`
            : L.status === 'error'
              ? `<p class="err">${L.error}</p>`
              : `<p class="note">Not connected yet.</p>`
      }
    </section>`
}

function renderWalletPanel() {
  const W = state.wallet
  const wallets = installedWallets()
  const desk = W.desk
  const phaseNow = desk?.datum.phase
  const open = !!desk && phaseNow !== 'Closed'
  const dis = (ok) => (ok && !W.busy ? '' : 'disabled')
  const ada = (l) => (l == null ? '…' : `${(Number(l) / 1e6).toFixed(2)} tADA`)
  return `
    <section class="panel wallet">
      <h2>Real preprod · CIP-30 wallet</h2>
      <p class="note">
        <strong>One-wallet demo:</strong> your CIP-30 wallet plays all three seats, oracle, and
        fee — so you can open, deposit×3, and settle yourself. Each step is a real preprod tx
        checked by the same validator as a three-player table.
        ${state.providerProxy ? '' : 'Uses the provider settings below. '}
        Switch the wallet to <strong>preprod</strong> and fund ~20 tADA
        (<a class="link" target="_blank" rel="noreferrer"
          href="https://docs.cardano.org/cardano-testnets/tools/faucet">faucet</a>);
        settle returns the pot, so you only pay fees.
      </p>
      <div class="row">
        <select id="wallet-choice" ${wallets.length ? '' : 'disabled'}>
          ${
            wallets.length
              ? wallets
                  .map(
                    (w) =>
                      `<option value="${w.id}" ${W.choice === w.id ? 'selected' : ''}>${w.name}</option>`,
                  )
                  .join('')
              : '<option>No CIP-30 wallet detected</option>'
          }
        </select>
        <button id="wallet-connect" ${dis(wallets.length > 0)}>${
          W.session ? 'Reconnect' : 'Connect wallet'
        }</button>
        ${
          W.session
            ? `<span class="note"><code>${W.address.slice(0, 18)}…${W.address.slice(-6)}</code> · ${ada(W.lovelace)}</span>`
            : ''
        }
      </div>
      <div class="row">
        <button id="wallet-open" ${dis(W.session && !open)}>Open table · 5 ADA stake</button>
        ${SEAT_LABELS.map(
          (name, i) =>
            `<button class="ghost" data-wdep="${i}" ${dis(
              open && phaseNow === 'Open' && !desk.datum.deposited[i],
            )}>Deposit ${name}</button>`,
        ).join('')}
        <button id="wallet-settle" ${dis(open && phaseNow === 'Seated')}>Settle as oracle</button>
      </div>
      <p class="note">${
        W.busy
          ? `⏳ ${W.busy}`
          : desk
            ? `Desk phase <strong>${phaseNow}</strong> · deposited ${
                desk.datum.deposited.filter(Boolean).length
              }/3`
            : W.session
              ? 'Connected. Open a table to start.'
              : 'Not connected.'
      }</p>
      ${W.error ? `<p class="err">${W.error}</p>` : ''}
      ${
        W.txs.length
          ? `<ol class="txs">${W.txs
              .map(
                (t) =>
                  `<li>${t.label} · <a class="link" target="_blank" rel="noreferrer" href="${cardanoscan(
                    t.txHash,
                  )}">${t.txHash.slice(0, 16)}…</a></li>`,
              )
              .join('')}</ol>`
          : ''
      }
    </section>`
}

function render() {
  const app = document.getElementById('app')
  const p = phase()
  const fee = feeOf(pot(), FEE_BPS)
  const steps = [
    ['open', 'Open'],
    ['bet', 'Deposit×3'],
    ['live', 'Play board'],
    ['settle', 'Settle'],
    ['done', 'Rake on-chain'],
  ]
  const B = state.board
  const lockedEscrow = state.deposited.every(Boolean) && state.winner == null && state.step === 'live'

  app.innerHTML = `
  <main>
    <header>
      <h1>Counselor's Table · DeskEscrow</h1>
      <p>
        Three houses lock ADA into one Cardano desk:
        <strong>Stark · Lannister · Targaryen</strong>.
        The Ice &amp; Fire board stays <em>off-chain</em>. When a house falls, the oracle
        settles the pot on-chain — winner paid, platform rake taken, no “trust me, send ADA”.
      </p>
      <div class="row">
        <button id="full-demo" ${state.demoRunning ? 'disabled' : ''}>▶ Run full demo</button>
        <span class="note">Open → Deposit×3 → board → Settle + rake</span>
      </div>
    </header>

    <div class="flow">
      ${steps
        .map(
          ([id, label]) =>
            `<span class="${state.step === id ? 'on' : ''}">${label}</span>`,
        )
        .join('')}
    </div>

    <div class="stage">
      <div class="stage-board">
        ${renderBoardSvg({
          pieces: B.pieces,
          eliminated: B.eliminated,
          lastId: B.lastId,
          lastFrom: B.lastFrom,
          checked: B.checked,
          overlay: B.overlay,
          locked: lockedEscrow && !B.overlay,
        })}
        <p class="piece-legend" title="Piece letters">
          <span><b>K</b> King</span>
          <span><b>G</b> Guard</span>
          <span><b>B</b> Bishop</span>
          <span><b>N</b> Knight</span>
          <span><b>R</b> Rook</span>
          <span><b>C</b> Cannon</span>
          <span><b>P</b> Pawn</span>
        </p>
        <p class="note board-caption">
          Off-chain board for the match. Escrow never trusts these moves — only seat deposits
          and the oracle settle.
        </p>
      </div>
      <div class="stage-side">
        <div class="grid seats">
          ${SEAT_LABELS.map(
            (name, i) => `
            <div class="card ${SEAT_CSS[i]} ${B.eliminated[i] ? 'elim' : ''}">
              <div class="house">${name}</div>
              <h3>Seat ${i}</h3>
              <div class="meta">stake 5 ADA<br/>${
                state.deposited[i]
                  ? '<span class="badge ok">LOCKED</span>'
                  : '<span class="badge">waiting</span>'
              }${B.eliminated[i] ? ' <span class="badge">OUT</span>' : ''}
              ${state.winner === i ? ' <span class="badge ok">WINNER</span>' : ''}</div>
              <button ${
                state.deposited[i] || state.winner != null || state.demoRunning ? 'disabled' : ''
              } data-dep="${i}">Deposit</button>
            </div>`,
          ).join('')}
        </div>

        <section class="panel">
          <h2>Table controls</h2>
          <div class="row">
            <button id="open" ${state.demoRunning ? 'disabled' : ''}>Open table</button>
            <button class="ghost" id="play-board" ${
              state.deposited.every(Boolean) && state.winner == null && !state.demoRunning
                ? ''
                : 'disabled'
            }>Play board plies</button>
            <button id="settle" ${
              state.winner != null && state.step !== 'done' && !state.demoRunning ? '' : 'disabled'
            }>Settle + rake</button>
          </div>
          <p class="note">Pot ${pot()} lovelace · fee ${fee} · winner payout ${
            pot() - fee
          } · phase <strong>${p}</strong></p>
        </section>
      </div>
    </div>

    ${renderWalletPanel()}

    ${renderLivePanel()}

    <section class="panel">
      <h2>Event log</h2>
      <pre>${state.log.join('\n') || 'Run full demo, or open a table to begin.'}</pre>
    </section>
  </main>`

  document.getElementById('full-demo')?.addEventListener('click', () => runFullDemo())
  document.getElementById('open')?.addEventListener('click', openTable)
  document.getElementById('play-board')?.addEventListener('click', () => {
    state.demoRunning = true
    playBoardDemo().finally(() => {
      state.demoRunning = false
      render()
    })
  })
  document.getElementById('settle')?.addEventListener('click', settle)
  document.getElementById('toggle-provider')?.addEventListener('click', () => {
    state.showProviderAdvanced = !state.showProviderAdvanced
    render()
  })
  document.getElementById('connect')?.addEventListener('click', () => {
    const baseEl = document.getElementById('prov-base')
    const keyEl = document.getElementById('prov-key')
    if (baseEl) state.providerBase = baseEl.value.trim() || DEFAULT_BASE
    if (keyEl) {
      state.providerKey = keyEl.value || ''
      state.providerProxy = false
    }
    connectPreprod()
  })
  app.querySelectorAll('[data-dep]').forEach((btn) => {
    btn.addEventListener('click', () => deposit(Number(btn.getAttribute('data-dep'))))
  })
  document.getElementById('wallet-choice')?.addEventListener('change', (e) => {
    state.wallet.choice = e.target.value
  })
  document.getElementById('wallet-connect')?.addEventListener('click', () => {
    const baseEl = document.getElementById('prov-base')
    const keyEl = document.getElementById('prov-key')
    if (baseEl) state.providerBase = baseEl.value.trim() || DEFAULT_BASE
    if (keyEl) {
      state.providerKey = keyEl.value || ''
      state.providerProxy = false
    }
    walletConnect()
  })
  document.getElementById('wallet-open')?.addEventListener('click', walletOpen)
  document.getElementById('wallet-settle')?.addEventListener('click', walletSettle)
  app.querySelectorAll('[data-wdep]').forEach((btn) => {
    btn.addEventListener('click', () => walletDeposit(Number(btn.getAttribute('data-wdep'))))
  })
}

async function boot() {
  // Local only: `?tw=1` loads a gitignored CIP-30 shim (frontend/src/testWallet.local.js).
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('tw')) {
    try {
      const m = await import(/* @vite-ignore */ '/src/testWallet.local.js')
      m.installTestWallet()
      state.wallet.choice = 'testwallet'
    } catch (e) {
      console.warn('test wallet not loaded', e)
    }
  }
  render()
  if (providerReady()) connectPreprod()
  // Wallet extensions inject window.cardano shortly after load.
  let walletPolls = 0
  const walletPoll = setInterval(() => {
    if (installedWallets().length || ++walletPolls > 10) {
      clearInterval(walletPoll)
      render()
    }
  }, 300)
}
boot()
