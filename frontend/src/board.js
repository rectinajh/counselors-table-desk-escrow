/**
 * Off-chain three-camp board — Solana AI Tavern visual language
 * (BoardFace + OPT_CIRCLE_XY) with Ice & Fire houses.
 * Opening = standard sanren setup (16 pieces × 3 camps).
 */
import { OPT_CIRCLE_VB, OPT_CIRCLE_XY, OPT_PIECE_R, displayOf, phoneBoardView } from './optCircleDisplay.js'
import { boardFaceMarkup } from './boardFace.js'

export const SEAT = ['Stark', 'Lannister', 'Targaryen']
export const COLORS = ['#6b8a9e', '#c4a35a', '#c22a2f']
const FACE = 'Kaiti SC, STKaiti, KaiTi, Songti SC, Noto Serif SC, Georgia, serif'
const R = OPT_PIECE_R * 1.08

/** General / Soldier faces by seat (product rules: 帅将王 · 兵卒勇). */
const KING = ['帅', '将', '王']
const PAWN = ['兵', '卒', '勇']

/**
 * Standard sanren opening nodes (camp-local backline / cannon / soldier ranks).
 * seat0 Stark top · seat1 Lannister SW · seat2 Targaryen SE.
 */
const OPENING = [
  // Stark (seat 0) — rim at top, king on backline center (node 49), NOT board center
  { id: 's0r0', seat: 0, label: '车', node: 45 },
  { id: 's0n1', seat: 0, label: '马', node: 46 },
  { id: 's0b2', seat: 0, label: '象', node: 47 },
  { id: 's0g3', seat: 0, label: '士', node: 48 },
  { id: 's0k', seat: 0, label: KING[0], node: 49 },
  { id: 's0g5', seat: 0, label: '士', node: 50 },
  { id: 's0b6', seat: 0, label: '象', node: 51 },
  { id: 's0n7', seat: 0, label: '马', node: 52 },
  { id: 's0r8', seat: 0, label: '车', node: 53 },
  { id: 's0c1', seat: 0, label: '炮', node: 64 },
  { id: 's0c7', seat: 0, label: '炮', node: 70 },
  { id: 's0p0', seat: 0, label: PAWN[0], node: 72 },
  { id: 's0p2', seat: 0, label: PAWN[0], node: 74 },
  { id: 's0p4', seat: 0, label: PAWN[0], node: 76 },
  { id: 's0p6', seat: 0, label: PAWN[0], node: 78 },
  { id: 's0p8', seat: 0, label: PAWN[0], node: 80 },
  // Lannister (seat 1)
  { id: 's1r0', seat: 1, label: '车', node: 0 },
  { id: 's1n1', seat: 1, label: '马', node: 1 },
  { id: 's1b2', seat: 1, label: '象', node: 2 },
  { id: 's1g3', seat: 1, label: '士', node: 3 },
  { id: 's1k', seat: 1, label: KING[1], node: 4 },
  { id: 's1g5', seat: 1, label: '士', node: 5 },
  { id: 's1b6', seat: 1, label: '象', node: 6 },
  { id: 's1n7', seat: 1, label: '马', node: 7 },
  { id: 's1r8', seat: 1, label: '车', node: 8 },
  { id: 's1c1', seat: 1, label: '炮', node: 19 },
  { id: 's1c7', seat: 1, label: '炮', node: 25 },
  { id: 's1p0', seat: 1, label: PAWN[1], node: 27 },
  { id: 's1p2', seat: 1, label: PAWN[1], node: 29 },
  { id: 's1p4', seat: 1, label: PAWN[1], node: 31 },
  { id: 's1p6', seat: 1, label: PAWN[1], node: 33 },
  { id: 's1p8', seat: 1, label: PAWN[1], node: 35 },
  // Targaryen (seat 2)
  { id: 's2r0', seat: 2, label: '车', node: 90 },
  { id: 's2n1', seat: 2, label: '马', node: 91 },
  { id: 's2b2', seat: 2, label: '象', node: 92 },
  { id: 's2g3', seat: 2, label: '士', node: 93 },
  { id: 's2k', seat: 2, label: KING[2], node: 94 },
  { id: 's2g5', seat: 2, label: '士', node: 95 },
  { id: 's2b6', seat: 2, label: '象', node: 96 },
  { id: 's2n7', seat: 2, label: '马', node: 97 },
  { id: 's2r8', seat: 2, label: '车', node: 98 },
  { id: 's2c1', seat: 2, label: '炮', node: 109 },
  { id: 's2c7', seat: 2, label: '炮', node: 115 },
  { id: 's2p0', seat: 2, label: PAWN[2], node: 117 },
  { id: 's2p2', seat: 2, label: PAWN[2], node: 119 },
  { id: 's2p4', seat: 2, label: PAWN[2], node: 121 },
  { id: 's2p6', seat: 2, label: PAWN[2], node: 123 },
  { id: 's2p8', seat: 2, label: PAWN[2], node: 125 },
]

export function openingPieces() {
  return OPENING.map((p) => ({ ...p }))
}

function seatIds(seat) {
  return OPENING.filter((p) => p.seat === seat).map((p) => p.id)
}

/** Scripted plies on real opening nodes (display-only; escrow ignores moves). */
export const DEMO_PLIES = [
  {
    msg: 'Stark develops 马 · Winter is coming, but tempo first',
    move: { id: 's0n1', node: 55 },
    lastId: 's0n1',
  },
  {
    msg: 'Lannister answers 炮 · a Lannister always pays their debts… in development',
    move: { id: 's1c1', node: 10 },
    lastId: 's1c1',
  },
  {
    msg: 'Targaryen 车 files the open lane · Fire and Blood',
    move: { id: 's2r0', node: 99 },
    lastId: 's2r0',
  },
  {
    msg: 'Stark 兵 advances down the central file',
    move: { id: 's0p4', node: 67 },
    lastId: 's0p4',
  },
  {
    msg: 'Stark 炮 pressures the Lannister palace · check',
    move: { id: 's0c1', node: 13 },
    lastId: 's0c1',
    checked: [false, true, false],
  },
  {
    msg: 'House Lannister falls · king captured (off-chain board)',
    remove: seatIds(1),
    eliminated: [false, true, false],
    overlay: 'Lannister falls',
    checked: [false, false, false],
  },
  {
    msg: 'Targaryen counterattacks toward the Wall',
    move: { id: 's2n1', node: 103 },
    lastId: 's2n1',
    checked: [true, false, false],
  },
  {
    msg: 'Stark 车 seals the file · House Targaryen eliminated',
    move: { id: 's0r0', node: 81 },
    lastId: 's0r0',
    remove: seatIds(2),
    eliminated: [false, true, true],
    overlay: 'Targaryen falls',
    checked: [false, false, false],
  },
  {
    msg: 'Last king standing — Stark wins. Oracle may Settle on Cardano.',
    winner: 0,
    overlay: 'Stark wins',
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
      const kingCheck =
        checked[p.seat] && (p.label === '帅' || p.label === '将' || p.label === '王')
      const fontSize = p.label.length > 1 ? R * 0.95 : R * 1.1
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
          fill="${ink}" font-size="${fontSize}" font-weight="700"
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
