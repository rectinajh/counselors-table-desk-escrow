/**
 * Off-chain three-camp board face for the DeskEscrow demo.
 * Visual language mirrors the Solana AI Tavern arena (circular three-seat
 * xiangqi). Not a rules engine — scripted plies only.
 */

export const SEAT = ['Wei', 'Shu', 'Wu']
export const SEAT_ZH = ['魏', '蜀', '吴']
export const COLORS = ['#6b8a9e', '#c4a35a', '#c22a2f']

/** Opening tableau: kings + a few pieces per camp (display coords). */
export function openingPieces() {
  return [
    // Wei (top)
    { id: 'wk', seat: 0, label: '帅', x: 0, y: -420 },
    { id: 'wr', seat: 0, label: '车', x: -120, y: -340 },
    { id: 'wn', seat: 0, label: '马', x: 120, y: -340 },
    { id: 'wp', seat: 0, label: '兵', x: 0, y: -260 },
    // Shu (bottom-left)
    { id: 'sk', seat: 1, label: '将', x: -360, y: 280 },
    { id: 'sr', seat: 1, label: '车', x: -280, y: 180 },
    { id: 'sn', seat: 1, label: '马', x: -420, y: 160 },
    { id: 'sp', seat: 1, label: '卒', x: -220, y: 220 },
    // Wu (bottom-right)
    { id: 'uk', seat: 2, label: '将', x: 360, y: 280 },
    { id: 'ur', seat: 2, label: '车', x: 280, y: 180 },
    { id: 'un', seat: 2, label: '马', x: 420, y: 160 },
    { id: 'up', seat: 2, label: '卒', x: 220, y: 220 },
  ]
}

/**
 * Scripted demo plies for the full flow (board stays off-chain).
 * Each step mutates pieces and may eliminate a seat / declare winner.
 */
export const DEMO_PLIES = [
  {
    msg: 'Wei develops 车 · tempo on the river',
    move: { id: 'wr', x: -40, y: -80 },
    lastId: 'wr',
  },
  {
    msg: 'Shu answers 马 · pressure the Wei flank',
    move: { id: 'sn', x: -160, y: 40 },
    lastId: 'sn',
  },
  {
    msg: 'Wu 车 files the open lane',
    move: { id: 'ur', x: 40, y: -40 },
    lastId: 'ur',
  },
  {
    msg: 'Wei 兵 advances · Shu king feels the check pressure',
    move: { id: 'wp', x: -80, y: 60 },
    lastId: 'wp',
    checked: [false, true, false],
  },
  {
    msg: 'Shu house falls · 将 captured (off-chain board)',
    remove: ['sk', 'sr', 'sn', 'sp'],
    eliminated: [false, true, false],
    overlay: '蜀灭',
  },
  {
    msg: 'Wu counterattacks · Wei 帅 holds',
    move: { id: 'un', x: 100, y: -100 },
    lastId: 'un',
    checked: [true, false, false],
  },
  {
    msg: 'Wei 车 seals the file · Wu eliminated',
    move: { id: 'wr', x: 200, y: 200 },
    lastId: 'wr',
    remove: ['uk', 'ur', 'un', 'up'],
    eliminated: [false, true, true],
    overlay: '吴灭',
  },
  {
    msg: 'Last king standing — Wei wins. Oracle may Settle on Cardano.',
    winner: 0,
    overlay: '魏胜',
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
      const kingCheck = checked[p.seat] && (p.label === '帅' || p.label === '将')
      return `
      <g class="ar-piece${moved ? ' moved' : ''}" transform="translate(${p.x} ${p.y})" opacity="${dim}">
        ${kingCheck ? `<circle r="${R + 12}" fill="none" stroke="#e0322d" stroke-width="5" class="check-ring"/>` : ''}
        ${moved ? `<circle r="${R + 7}" fill="none" stroke="${ink}" stroke-width="4"/>` : ''}
        <circle cy="6" r="${R}" fill="url(#arSide)"/>
        <circle r="${R}" fill="url(#arWood)"/>
        <circle r="${R - 3}" fill="none" stroke="${ink}" stroke-width="3.2"/>
        <text text-anchor="middle" dominant-baseline="central" y="1"
          fill="${ink}" font-size="${R * 1.05}" font-weight="700"
          font-family="Kaiti SC, STKaiti, KaiTi, Georgia, serif">${p.label}</text>
      </g>`
    })
    .join('')

  return `
  <div class="arena-board" role="img" aria-label="Three-seat Wei Shu Wu board">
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
      <!-- three camp rays -->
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
      <g font-family="Kaiti SC, STKaiti, KaiTi, Georgia, serif" font-weight="700" text-anchor="middle">
        <text x="0" y="${-rim - 36}" fill="${COLORS[0]}" font-size="36">魏 · Wei</text>
        <text x="${-rim * 0.82}" y="${rim * 0.72}" fill="${COLORS[1]}" font-size="28">蜀 · Shu</text>
        <text x="${rim * 0.82}" y="${rim * 0.72}" fill="${COLORS[2]}" font-size="28">吴 · Wu</text>
      </g>
      ${pieceNodes}
    </svg>
  </div>`
}
