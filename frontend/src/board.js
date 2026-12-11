/**
 * Off-chain three-camp board for Counselor's Table DeskEscrow.
 * Same Ice & Fire houses as the Celo strip: Stark · Lannister · Targaryen.
 * Pieces use chess letters (K/R/N/B/G/C/P). Display only — not a rules engine.
 */

export const SEAT = ['Stark', 'Lannister', 'Targaryen']
export const COLORS = ['#6b8a9e', '#c4a35a', '#c22a2f']

/** Opening tableau: kings + a few pieces per house. */
export function openingPieces() {
  return [
    // Stark (top / North)
    { id: 'sk', seat: 0, label: 'K', x: 0, y: -420 },
    { id: 'sr', seat: 0, label: 'R', x: -120, y: -340 },
    { id: 'sn', seat: 0, label: 'N', x: 120, y: -340 },
    { id: 'sp', seat: 0, label: 'P', x: 0, y: -260 },
    // Lannister (bottom-left / West)
    { id: 'lk', seat: 1, label: 'K', x: -360, y: 280 },
    { id: 'lr', seat: 1, label: 'R', x: -280, y: 180 },
    { id: 'ln', seat: 1, label: 'N', x: -420, y: 160 },
    { id: 'lp', seat: 1, label: 'P', x: -220, y: 220 },
    // Targaryen (bottom-right / East)
    { id: 'tk', seat: 2, label: 'K', x: 360, y: 280 },
    { id: 'tr', seat: 2, label: 'R', x: 280, y: 180 },
    { id: 'tn', seat: 2, label: 'N', x: 420, y: 160 },
    { id: 'tp', seat: 2, label: 'P', x: 220, y: 220 },
  ]
}

export const DEMO_PLIES = [
  {
    msg: 'Stark develops R · Winter is coming, but tempo first',
    move: { id: 'sr', x: -40, y: -80 },
    lastId: 'sr',
  },
  {
    msg: 'Lannister answers N · a Lannister always pays their debts… in development',
    move: { id: 'ln', x: -160, y: 40 },
    lastId: 'ln',
  },
  {
    msg: 'Targaryen R files the open lane · Fire and Blood',
    move: { id: 'tr', x: 40, y: -40 },
    lastId: 'tr',
  },
  {
    msg: 'Stark P advances · Lannister king feels the pressure',
    move: { id: 'sp', x: -80, y: 60 },
    lastId: 'sp',
    checked: [false, true, false],
  },
  {
    msg: 'House Lannister falls · king captured (off-chain board)',
    remove: ['lk', 'lr', 'ln', 'lp'],
    eliminated: [false, true, false],
    overlay: 'Lannister falls',
  },
  {
    msg: 'Targaryen counterattacks · Stark king holds the Wall',
    move: { id: 'tn', x: 100, y: -100 },
    lastId: 'tn',
    checked: [true, false, false],
  },
  {
    msg: 'Stark R seals the file · House Targaryen eliminated',
    move: { id: 'sr', x: 200, y: 200 },
    lastId: 'sr',
    remove: ['tk', 'tr', 'tn', 'tp'],
    eliminated: [false, true, true],
    overlay: 'Targaryen falls',
  },
  {
    msg: 'Last king standing — Stark wins. Oracle may Settle on Cardano.',
    winner: 0,
    overlay: 'Stark wins',
    checked: [false, false, false],
  },
]

export function applyPly(pieces, ply) {
  let next = pieces.map((p) => ({ ...p }))
  if (ply.remove) {
    const drop = new Set(ply.remove)
    next = next.filter((p) => !drop.has(p.id))
  }
  if (ply.move) {
    const i = next.findIndex((p) => p.id === ply.move.id)
    if (i >= 0) next[i] = { ...next[i], x: ply.move.x, y: ply.move.y }
  }
  return next
}

const R = 34

export function renderBoardSvg({
  pieces,
  eliminated = [false, false, false],
  lastId = null,
  checked = [false, false, false],
  overlay = null,
  locked = false,
}) {
  const rim = 560
  const pieceNodes = pieces
    .map((p) => {
      const ink = COLORS[p.seat]
      const dim = eliminated[p.seat] ? 0.28 : 0.95
      const moved = p.id === lastId
      const kingCheck = checked[p.seat] && p.label === 'K'
      return `
      <g class="ar-piece${moved ? ' moved' : ''}" transform="translate(${p.x} ${p.y})" opacity="${dim}">
        ${kingCheck ? `<circle r="${R + 12}" fill="none" stroke="#e0322d" stroke-width="5" class="check-ring"/>` : ''}
        ${moved ? `<circle r="${R + 7}" fill="none" stroke="${ink}" stroke-width="4"/>` : ''}
        <circle cy="6" r="${R}" fill="url(#arSide)"/>
        <circle r="${R}" fill="url(#arWood)"/>
        <circle r="${R - 3}" fill="none" stroke="${ink}" stroke-width="3.2"/>
        <text text-anchor="middle" dominant-baseline="central" y="1"
          fill="${ink}" font-size="${R * 1.05}" font-weight="700"
          font-family="Georgia, 'Times New Roman', serif">${p.label}</text>
      </g>`
    })
    .join('')

  return `
  <div class="arena-board" role="img" aria-label="Three-house Stark Lannister Targaryen board">
    ${overlay ? `<div class="board-chip">${overlay}</div>` : ''}
    ${locked ? `<div class="board-chip chip-lock">ESCROW LOCKED</div>` : ''}
    <svg viewBox="${-rim - 80} ${-rim - 100} ${(rim + 80) * 2} ${(rim + 100) * 2}">
      <defs>
        <radialGradient id="boardPaper" cx="50%" cy="46%" r="62%">
          <stop offset="0%" stop-color="#fffaf0"/>
          <stop offset="55%" stop-color="#f3ebe0"/>
          <stop offset="100%" stop-color="#e8dcc8"/>
        </radialGradient>
        <radialGradient id="arWood" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stop-color="#fffdf6"/>
          <stop offset="30%" stop-color="#f7ebcf"/>
          <stop offset="70%" stop-color="#e4c898"/>
          <stop offset="100%" stop-color="#c9a66e"/>
        </radialGradient>
        <linearGradient id="arSide" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#b89562"/>
          <stop offset="100%" stop-color="#4a3018"/>
        </linearGradient>
      </defs>
      <circle cx="0" cy="0" r="${rim + 2}" fill="url(#boardPaper)"/>
      <g fill="none" stroke="#cf3a72" stroke-width="3.2" opacity="0.9">
        <circle cx="0" cy="0" r="${rim}" />
        <path d="M 0 ${-rim} L 0 -40"/>
        <path d="M ${-rim * 0.86} ${rim * 0.5} L -35 20"/>
        <path d="M ${rim * 0.86} ${rim * 0.5} L 35 20"/>
        <path d="M ${-rim * 0.7} ${-rim * 0.2} L ${rim * 0.7} ${-rim * 0.2}"/>
        <path d="M ${-rim * 0.55} ${rim * 0.55} L ${rim * 0.55} ${rim * 0.55}"/>
        <path d="M ${-rim * 0.4} ${-rim * 0.55} L ${-rim * 0.15} ${rim * 0.35}"/>
        <path d="M ${rim * 0.4} ${-rim * 0.55} L ${rim * 0.15} ${rim * 0.35}"/>
      </g>
      <g font-family="Georgia, 'Times New Roman', serif" font-weight="700" text-anchor="middle">
        <text x="0" y="${-rim - 36}" fill="${COLORS[0]}" font-size="34">STARK</text>
        <text x="${-rim * 0.78}" y="${rim * 0.72}" fill="${COLORS[1]}" font-size="26">LANNISTER</text>
        <text x="${rim * 0.78}" y="${rim * 0.72}" fill="${COLORS[2]}" font-size="26">TARGARYEN</text>
      </g>
      ${pieceNodes}
    </svg>
  </div>`
}
