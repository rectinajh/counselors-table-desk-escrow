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
  'addr_test1wzna7qflnrq2tcq6c3q94upvazwy2pex98lsrzql9efnvpsxv0nen'
const SCRIPT_HASH = 'a7df013f98c0a5e01ac4405af02ce89c45072629ff01881f2e533606'
const DEFAULT_BASE =
  import.meta.env.VITE_BLOCKFROST_URL ||
  'https://cardano-preprod.blockfrost-m1.dmtr.host'
const EVIDENCE = {
  open: 'c173fc96dab1200bcbf06c1bf1ee8970651c17496117bbf381afb8c4c07774c2',
  settle: '89846164bde5117dc590e0f74662738d299f9b085fb040d08d15d0da6634d39f',
  refund: 'e3706f471f988ee51e90d66ec725ddab8788f50716c1e9279c285de3327e6d57',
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

function settle() {
  if (state.winner == null) return
  const fee = feeOf(pot(), FEE_BPS)
  const payout = pot() - fee
  state.step = 'done'
  state.board.overlay = `${BOARD_SEAT[state.winner]} wins · rake`
  push(
    `Settle · ${SEAT_LABELS[state.winner]} receives ${payout} lovelace · platform fee ${fee} (${FEE_BPS} bps)`,
  )
  push('Oracle signs Settle { winner } — ContractsLibrary is_authorized(VerificationKey)')
  push(`Live settle: https://preprod.cardanoscan.io/transaction/${EVIDENCE.settle}`)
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

async function demeterFetch(path) {
  const key = state.providerKey.trim()
  if (!key) throw new Error('Paste a Demeter / Blockfrost project key first')
  const base = state.providerBase.replace(/\/$/, '')
  const url = `${base}/api/v0${path}`
  const res = await fetch(url, {
    headers: {
      project_id: key,
      'dmtr-api-key': key,
    },
  })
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
      const h = await fetch(`${base}/health`, {
        headers: { project_id: key, 'dmtr-api-key': key },
      })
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
  return `
    <section class="panel live">
      <h2>Live preprod</h2>
      <p class="note">
        Cardano <strong>preprod</strong> via Demeter / Blockfrost key
        (<code>VITE_DEMETER_API_KEY</code> or paste). Signed txs:
        <code>off-chain/scripts/preprod-live.mjs</code>.
      </p>
      <div class="row">
        <input id="prov-base" style="flex:1;min-width:220px" value="${state.providerBase}"
          placeholder="Blockfrost base URL" />
      </div>
      <div class="row">
        <input id="prov-key" style="flex:1;min-width:220px" type="password"
          value="${state.providerKey}" placeholder="project_id / dmtr-api-key" />
        <button id="connect">Connect preprod</button>
      </div>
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
            ? `<p class="note">Querying Demeter…</p>`
            : L.status === 'error'
              ? `<p class="err">${L.error}</p>`
              : `<p class="note">Not connected yet.</p>`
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
        In Westeros, three houses sit at one table:
        <strong>Stark · Lannister · Targaryen</strong>.
        The Ice &amp; Fire board stays <em>off-chain</em>. When a house falls, Cardano
        DeskEscrow pays the pot — escrow instead of “trust me, send ADA”.
        Built with <code>cardano-init</code> + ContractsLibrary for AlwaysTrue DevX
        (same story as our Celo strip; money rail is ADA on preprod).
      </p>
      <div class="row">
        <button id="full-demo" ${state.demoRunning ? 'disabled' : ''}>▶ Run full demo</button>
        <span class="note">Open → Deposit×3 → board plies → Settle + rake</span>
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
        <p class="piece-legend" title="Xiangqi pieces in English letters (Solana AI Tavern style)">
          <span><b>K</b> King</span>
          <span><b>G</b> Guard</span>
          <span><b>B</b> Bishop</span>
          <span><b>N</b> Knight</span>
          <span><b>R</b> Rook</span>
          <span><b>C</b> Cannon</span>
          <span><b>P</b> Pawn</span>
        </p>
        <p class="note board-caption">
          Off-chain three-camp board (display only · same visual language as Solana AI Tavern).
          Escrow never trusts these moves — only seat deposits + oracle settle.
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
  document.getElementById('connect')?.addEventListener('click', () => {
    state.providerBase = document.getElementById('prov-base')?.value?.trim() || DEFAULT_BASE
    state.providerKey = document.getElementById('prov-key')?.value || ''
    connectPreprod()
  })
  app.querySelectorAll('[data-dep]').forEach((btn) => {
    btn.addEventListener('click', () => deposit(Number(btn.getAttribute('data-dep'))))
  })
}

render()
if (state.providerKey) connectPreprod()
