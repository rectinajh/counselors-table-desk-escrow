/**
 * Off-chain three-camp board — Solana AI Tavern visual language
 * (BoardFace grid + wood pieces) with Ice & Fire houses.
 */
import { OPT_CIRCLE_VB, OPT_CIRCLE_XY, OPT_PIECE_R, displayOf, phoneBoardView } from './optCircleDisplay.js'
import { boardFaceMarkup } from './boardFace.js'

export const SEAT = ['Stark', 'Lannister', 'Targaryen']
export const COLORS = ['#6b8a9e', '#c4a35a', '#c22a2f']
const FACE = 'Kaiti SC, STKaiti, KaiTi, Songti SC, Noto Serif SC, Georgia, serif'
const R = OPT_PIECE_R * 1.08

/**
 * Opening tableau on real display nodes (Stark top / Lannister SW / Targaryen SE).
 * Chinese piece faces match Solana AI Tavern wood tokens.
 */
export function openingPieces() {
  return [
    // Stark (top)
    { id: 'sk', seat: 0, label: '帅', node: 85 },
    { id: 'sr', seat: 0, label: '车', node: 81 },
    { id: 'sn', seat: 0, label: '马', node: 82 },
    { id: 'sp', seat: 0, label: '兵', node: 76 },
    // Lannister (bottom-left)
    { id: 'lk', seat: 1, label: '将', node: 40 },
    { id: 'lr', seat: 1, label: '车', node: 31 },
    { id: 'ln', seat: 1, label: '马', node: 22 },
    { id: 'lp', seat: 1, label: '卒', node: 33 },
    // Targaryen (bottom-right)
    { id: 'tk', seat: 2, label: '将', node: 130 },
    { id: 'tr', seat: 2, label: '车', node: 121 },
    { id: 'tn', seat: 2, label: '马', node: 112 },
    { id: 'tp', seat: 2, label: '卒', node: 123 },
  ]
}

/** Scripted plies — mutate node ids (Solana-style last-move highlight). */
export const DEMO_PLIES = [
  {
    msg: 'Stark develops 车 · Winter is coming, but tempo first',
    move: { id: 'sr', node: 67 },
    lastId: 'sr',
  },
  {
    msg: 'Lannister answers 马 · a Lannister always pays their debts… in development',
    move: { id: 'ln', node: 14 },
    lastId: 'ln',
  },
  {
    msg: 'Targaryen 车 files the open lane · Fire and Blood',
    move: { id: 'tr', node: 104 },
    lastId: 'tr',
  },
  {
    msg: 'Stark 兵 advances · Lannister king feels the pressure',
    move: { id: 'sp', node: 58 },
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
    move: { id: 'tn', node: 86 },
    lastId: 'tn',
    checked: [true, false, false],
  },
  {
    msg: 'Stark 车 seals the file · House Targaryen eliminated',
    move: { id: 'sr', node: 115 },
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
    if (i >= 0) next[i] = { ...next[i], node: ply.move.node }
  }
  return next
}

export function renderBoardSvg({
  pieces,
  eliminated = [false, false, false],
  lastId = null,
  lastFrom = null,
  checked = [false, false, false],
  overlay = null,
  locked = false,
}) {
  const thick = Math.max(6.5, R * 0.28)
  const lastPiece = lastId ? pieces.find((p) => p.id === lastId) : null
  const lastTo = lastPiece?.node

  const fromGlow =
    lastFrom != null && OPT_CIRCLE_XY[lastFrom]
      ? `<circle cx="${OPT_CIRCLE_XY[lastFrom][0]}" cy="${OPT_CIRCLE_XY[lastFrom][1]}" r="${R * 0.55}" fill="rgba(90,120,160,0.3)"/>`
      : ''

  const toGlow =
    lastTo != null && OPT_CIRCLE_XY[lastTo]
      ? `<circle cx="${OPT_CIRCLE_XY[lastTo][0]}" cy="${OPT_CIRCLE_XY[lastTo][1]}" r="${R * 0.4}" fill="rgba(196,163,90,0.22)"/>`
      : ''

  const pieceNodes = pieces
    .map((p) => {
      const [x, y] = displayOf(p.node)
      const ink = COLORS[p.seat]
      const dim = eliminated[p.seat] ? 0.3 : 0.95
      const moved = p.id === lastId
      const kingCheck = checked[p.seat] && (p.label === '帅' || p.label === '将')
      return `
      <g class="ar-piece${moved ? ' moved' : ''}" transform="translate(${x} ${y})" opacity="${dim}">
        ${kingCheck ? `<circle r="${R + 12}" fill="none" stroke="#e0322d" stroke-width="5" class="check-ring"/>` : ''}
        ${moved ? `<circle r="${R + 7}" fill="none" stroke="${ink}" stroke-width="4"/>` : ''}
        <g filter="url(#arShadow)">
          <circle cy="${thick}" r="${R}" fill="url(#arSide)"/>
        </g>
        <circle r="${R}" fill="url(#arWood)"/>
        <circle r="${R - 3}" fill="none" stroke="${ink}" stroke-width="3.2"/>
        <text text-anchor="middle" dominant-baseline="central" y="0.6"
          fill="${ink}" font-size="${R * 1.1}" font-weight="700"
          font-family="${FACE}">${p.label}</text>
      </g>`
    })
    .join('')

  const view = phoneBoardView(OPT_CIRCLE_VB).join(' ')

  return `
  <div class="arena-board" role="img" aria-label="Three-house Stark Lannister Targaryen board">
    ${overlay ? `<div class="board-chip">${overlay}</div>` : ''}
    ${locked && !overlay ? `<div class="board-chip chip-lock">ESCROW LOCKED</div>` : ''}
    <svg viewBox="${view}">
      ${boardFaceMarkup()}
      ${fromGlow}
      ${toGlow}
      ${pieceNodes}
    </svg>
  </div>`
}
