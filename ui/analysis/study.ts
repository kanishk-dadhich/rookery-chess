import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Color, Move } from 'chess.js'
import { other, outcome } from '../../shared/model.ts'
import type { Pair, Player, View } from '../../shared/model.ts'

export type Study = {
  players: Pair<Player>
  moves: Move[]
  result: string
  source: 'match' | 'demo' | 'import'
  final: 'draw' | 'mate' | null
}

export const example = '1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0'
export const maxPgn = 65536
export const pgnError = 'Enter one legal game in PGN, up to 64 KB and 600 half-moves.'

function terminal(board: Chess): Study['final'] {
  if (board.isCheckmate()) return 'mate'
  return board.isDraw() ? 'draw' : null
}

export function studyMatch(game: View): Study {
  if (!game.ending || game.phase !== 'ended' || !game.moves.length) throw Error('Finish a game first.')
  const board = new Chess()
  const moves = game.moves.map(m => board.move(m))
  return {players: game.players, moves, source:'match', result:outcome(game.ending), final:terminal(board)}
}

function validateSetup(fen: string) {
  if (fen === DEFAULT_POSITION) return
  const board = new Chess(fen)
  const pieces = board.board().flat().filter(p => !!p)
  const last = other(board.turn())
  const king = pieces.find(p => p.color === last && p.type === 'k')
  if (!king || board.isAttacked(king.square, board.turn())) throw Error(pgnError)
  for (const side of ['w','b'] as const) {
    const army = pieces.filter(p => p.color === side)
    const count = (piece:string) => army.filter(p => p.type === piece).length
    const promotions = Math.max(0, count('q') - 1) +
      ['b','n','r'].reduce((n,p) => n + Math.max(0, count(p) - 2), 0)
    if (army.length > 16 || count('p') + promotions > 8 || count('k') !== 1) throw Error(pgnError)
    const rank = side === 'w' ? '1' : '8'
    const rights = board.getCastlingRights(side)
    for (const flank of ['q','k'] as const) {
      if (!rights[flank]) continue
      const rook = board.get((flank === 'q' ? 'a' : 'h') + rank as 'a1'|'h1'|'a8'|'h8')
      if (rook?.color !== side || rook.type !== 'r' || !army.some(p => p.type === 'k' && p.square === 'e'+rank)) throw Error(pgnError)
    }
  }
  const fields = fen.split(' ')
  if (+fields[4] > 10000 || +fields[5] > 10000) throw Error(pgnError)
}

export function studyPgn(pgn: string, demo = false): Study {
  if (!pgn.trim() || pgn.length > maxPgn) throw Error(pgnError)
  const board = new Chess()
  board.loadPgn(pgn.trim().replace(/\r\n?/g,'\n'))
  const moves = board.history({verbose:true})
  if (!moves.length || moves.length > 600 || moves.some(m => m.captured === 'k')) throw Error(pgnError)
  validateSetup(moves[0].before)
  const tags = board.getHeaders()
  const player = (name:string, side:Color):Player => ({
    name: name && name !== '?' ? name.slice(0,40) : demo ? side === 'w' ? 'Hazel' : 'Rowan' : side === 'w' ? 'White' : 'Black',
    avatar:side === 'w' ? 0 : 2
  })
  const final = terminal(board)
  const result = final === 'mate' ? board.turn() === 'b' ? 'White wins' : 'Black wins'
    : final === 'draw' ? 'Draw' : tags.Result === '1-0' ? 'White wins' : tags.Result === '0-1' ? 'Black wins'
    : tags.Result === '1/2-1/2' ? 'Draw' : 'Imported game'
  return {players:{w:player(tags.White,'w'),b:player(tags.Black,'b')}, moves, result, source:demo?'demo':'import', final}
}

export function moveName(move: Move) {
  return move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san
}

export function lineMoves(fen: string, pv: string[]) {
  const board = new Chess(fen), line: Move[] = []
  for (const uci of pv.slice(0,5)) {
    try { line.push(board.move(uci)) } catch { break }
  }
  return line
}
