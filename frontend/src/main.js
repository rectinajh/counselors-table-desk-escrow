/** Browser demo — pure JS mirror of off-chain feeOf / seat labels (no Node Mesh). */
const SEAT_LABELS = ['Wei', 'Shu', 'Wu']
const STAKE = 5_000_000n
const FEE_BPS = 250

function feeOf(pot, feeBps) {
  return (pot * BigInt(feeBps)) / 10_000n
}

const state = {
  step: 'open',
  deposited: [false, false, false],
  winner: null,
  log: [],
  scriptAddress: 'addr_test1wr55l0gkuvszf9nmh258qfpuvpqqxuk74fqf4c5xzmd327q6cutcs',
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
      <h2>Table controls</h2>
      <div class="row">
        <button id="open">Open table</button>
        <button class="ghost" id="sim" ${
          state.deposited.every(Boolean) && state.winner == null ? '' : 'disabled'
        }>Simulate endgame (Wei wins)</button>
        <button id="settle" ${
          state.winner != null && state.step !== 'done' ? '' : 'disabled'
        }>Settle + rake</button>
      </div>
      <p class="note">
        In-browser demo of the DeskEscrow flow. Wallet txs use Mesh against
        <strong>preprod</strong> via the off-chain package (<code>DEMETER_API_KEY</code> in <code>.env</code>).
        Script address: <code>${state.scriptAddress}</code>
      </p>
      <p class="note">Pot ${pot()} lovelace · fee ${fee} · winner payout ${
        pot() - fee
      } · phase <strong>${p}</strong></p>
    </section>

    <section class="panel">
      <h2>Event log</h2>
      <pre>${state.log.join('\n') || 'Open a table to begin.'}</pre>
    </section>
  </main>`

  document.getElementById('open')?.addEventListener('click', openTable)
  document.getElementById('sim')?.addEventListener('click', simulateEndgame)
  document.getElementById('settle')?.addEventListener('click', settle)
  app.querySelectorAll('[data-dep]').forEach((btn) => {
    btn.addEventListener('click', () => deposit(Number(btn.getAttribute('data-dep'))))
  })
}

render()
