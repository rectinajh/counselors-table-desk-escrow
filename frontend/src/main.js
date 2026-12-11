/**
 * DeskEscrow frontend — flow demo + Live preprod panel.
 * Accepts an external Demeter / Blockfrost-compatible key
 * (VITE_DEMETER_API_KEY or paste in UI). Signing txs stay in off-chain Mesh scripts.
 */
const SEAT_LABELS = ['Wei', 'Shu', 'Wu']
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
}

function feeOf(pot, feeBps) {
  return (pot * BigInt(feeBps)) / 10_000n
}

const state = {
  step: 'open',
  deposited: [false, false, false],
  winner: null,
  log: [],
  scriptAddress: SCRIPT_ADDRESS,
  providerKey: import.meta.env.VITE_DEMETER_API_KEY || '',
  providerBase: DEFAULT_BASE,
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

function openTable() {
  state.deposited = [false, false, false]
  state.winner = null
  state.step = 'bet'
  push('Opened table Wei/Shu/Wu · stake 5 ADA each · fee 2.5% · waiting deposits')
}

function deposit(seat) {
  if (state.deposited[seat]) return
  state.deposited[seat] = true
  const n = state.deposited.filter(Boolean).length
  push(`${SEAT_LABELS[seat]} deposited 5 ADA (${n}/3)`)
  if (n === 3) {
    state.step = 'live'
    push('All seats locked · board may start off-chain (sanguoxiangqi / simulate)')
  }
  render()
}

function simulateEndgame() {
  if (!state.deposited.every(Boolean)) return
  state.winner = 0
  state.step = 'settle'
  push('Simulated endgame: Wei wins (last king). Ready to settle on-chain.')
}

function settle() {
  if (state.winner == null) return
  const fee = feeOf(pot(), FEE_BPS)
  const payout = pot() - fee
  state.step = 'done'
  push(
    `Settle · winner Wei receives ${payout} lovelace · platform fee ${fee} lovelace (${FEE_BPS} bps)`,
  )
  push('Oracle must sign Settle { winner: 0 } — ContractsLibrary is_authorized(VerificationKey)')
  push(`Live settle on preprod: https://preprod.cardanoscan.io/transaction/${EVIDENCE.settle}`)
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
    // Demeter health (root or /health)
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
        Runs against Cardano <strong>preprod</strong> via your Demeter / Blockfrost-compatible key
        (env <code>VITE_DEMETER_API_KEY</code> or paste below). Signed open/deposit/settle txs use
        Mesh in <code>off-chain/scripts/preprod-live.mjs</code> with the same key.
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
                 href="https://preprod.cardanoscan.io/transaction/${EVIDENCE.open}">Open tx</a>
               ·
               <a class="link" target="_blank" rel="noreferrer"
                 href="https://preprod.cardanoscan.io/transaction/${EVIDENCE.settle}">Settle tx</a>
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
    ['live', 'Play off-chain'],
    ['settle', 'Settle'],
    ['done', 'On-chain'],
  ]
  app.innerHTML = `
  <main>
    <header>
      <h1>Counselor's Table · DeskEscrow</h1>
      <p>
        Three seats — <strong>Wei · Shu · Wu</strong> — lock ADA into a Cardano escrow.
        The board stays off-chain. When the last king stands, an oracle settles the pot
        and the platform takes a per-table rake. Built with <code>cardano-init</code>
        + ContractsLibrary authorization for AlwaysTrue DevX.
      </p>
    </header>

    ${renderLivePanel()}

    <div class="flow">
      ${steps
        .map(
          ([id, label]) =>
            `<span class="${state.step === id ? 'on' : ''}">${label}</span>`,
        )
        .join('')}
    </div>

    <div class="grid">
      ${SEAT_LABELS.map(
        (name, i) => `
        <div class="card ${['wei', 'shu', 'wu'][i]}">
          <div class="house">${name}</div>
          <h3>Seat ${i}</h3>
          <div class="meta">stake 5 ADA<br/>${
            state.deposited[i]
              ? '<span class="badge ok">LOCKED</span>'
              : '<span class="badge">waiting</span>'
          }${state.winner === i ? ' <span class="badge ok">WINNER</span>' : ''}</div>
          <button ${state.deposited[i] || state.winner != null ? 'disabled' : ''} data-dep="${i}">Deposit</button>
        </div>`,
      ).join('')}
    </div>

    <section class="panel">
      <h2>Table controls (flow demo)</h2>
      <div class="row">
        <button id="open">Open table</button>
        <button class="ghost" id="sim" ${
          state.deposited.every(Boolean) && state.winner == null ? '' : 'disabled'
        }>Simulate endgame (Wei wins)</button>
        <button id="settle" ${
          state.winner != null && state.step !== 'done' ? '' : 'disabled'
        }>Settle + rake</button>
      </div>
      <p class="note">Pot ${pot()} lovelace · fee ${fee} · winner payout ${
        pot() - fee
      } · phase <strong>${p}</strong></p>
    </section>

    <section class="panel">
      <h2>Event log</h2>
      <pre>${state.log.join('\n') || 'Connect preprod or open a table to begin.'}</pre>
    </section>
  </main>`

  document.getElementById('open')?.addEventListener('click', openTable)
  document.getElementById('sim')?.addEventListener('click', simulateEndgame)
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
