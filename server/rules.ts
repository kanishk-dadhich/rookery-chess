import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Color, Move } from 'chess.js'
import {
  agents, avatarCount, isSeat, modes, other, playersFor, remaining,
  times, timeOptions, validName,
} from '../shared/model.ts'
import type {
  Access, Command, Ending, Game, MoveInput, Pair, Profile, Role, Setup, View,
} from '../shared/model.ts'

// Store only digests of randomly generated access keys. Public views omit these too.
export type Room = { game: Game, owner: string, seats: Pair<string | null> }
export class Fault extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

function requireThat(ok: unknown, message = 'This action is unavailable.', status = 409): asserts ok {
  if (!ok) throw new Fault(message, status)
}

export function makeId() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => alphabet[byte & 31]).join('')
}

export function readProfile(profile: Profile): Profile {
  requireThat(profile && typeof profile.name === 'string' && validName.test(profile.name.trim())
    && Number.isInteger(profile.avatar) && profile.avatar >= 0 && profile.avatar < avatarCount,
    'Choose a valid guest name and portrait.', 400)
  return { name: profile.name.trim(), avatar: profile.avatar }
}

function initialClocks(time: Game['time']) {
  const ms = times[time].minutes * 60_000
  return { w: ms, b: ms }
}

const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const makeKey = () => hex(crypto.getRandomValues(new Uint8Array(24)))
export async function identityFor(key: string): Promise<string> {
  if (!key) return ''
  const bytes = new TextEncoder().encode(key)
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
}

export async function createRoom(setup: Setup, now: number): Promise<{ room: Room, access: Access }> {
  requireThat(setup && modes.includes(setup.mode) && ['random','w','b'].includes(setup.side)
    && timeOptions.includes(setup.time) && agents.includes(setup.agent),
    'Choose a valid game mode, side, opponent and time control.', 400)
  const { mode, time, side } = setup
  const profile = readProfile(setup.profile)
  const color: Color = side === 'random' ? crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'w' : 'b' : side
  const players = playersFor({ ...setup, profile }, color)
  const seats: Pair<string | null> = { w: null, b: null }
  const access: Access = { key: makeKey(), invites: {} }
  const owner = await identityFor(access.key)
  const joined: Pair<boolean> = { w: false, b: false }
  for (const seat of ['w','b'] as const) {
    if (mode === 'local') joined[seat] = true
    else if (mode !== 'bots' && seat === color) {
      joined[seat] = true
      seats[seat] = owner
    } else {
      const key = makeKey()
      access.invites![seat] = key
      seats[seat] = await identityFor(key)
    }
  }
  const game: Game = {
    id: makeId(), mode, time, players, phase: mode === 'local' ? 'playing' : 'waiting',
    ending: null, created: now, updated: now, started: now, clocks: initialClocks(time),
    version: 1, turn: 'w', moves: [], drawOffer: null, rematchOffer: null, joined, round: 1,
  }
  return { room: { game, owner, seats }, access }
}

export function roleOf(room: Room, identity: string): Role {
  if (!identity) return 'watch'
  if (identity === room.seats.w) return 'w'
  if (identity === room.seats.b) return 'b'
  if (identity === room.owner) return 'host'
  throw new Fault('This seat link is invalid. Ask the host for a fresh copy.', 403)
}
export function publicView(room: Room, identity: string, now: number): View {
  return { ...room.game, role: roleOf(room, identity), owner: room.owner === identity, now }
}
export const position = (game: Game) => game.moves.at(-1)?.after ?? DEFAULT_POSITION

function finish(game: Game, ending: Ending, now: number) {
  game.clocks = { w: remaining(game, 'w', now), b: remaining(game, 'b', now) }
  game.phase = 'ended'
  game.ending = ending
  game.drawOffer = null
  game.started = now
}

// A flag fall is a draw when the other side has no possible mating material.
function noMatingMaterial(board: Chess, side: Color) {
  const pieces = board.board().flat().filter(p => p && p.type !== 'k')
  const mine = pieces.filter(p => p!.color === side)
  if (!mine.length || board.isInsufficientMaterial()) return true
  if (mine.length === 1 && mine[0]!.type === 'n')
    return pieces.every(p => p!.color === side || p!.type === 'q')
  if (mine.every(p => p!.type === 'b')) {
    const square = board.squareColor(mine[0]!.square)
    return pieces.every(p => p!.type === 'b' && board.squareColor(p!.square) === square)
  }
  return false
}

export function expire(game: Game, now: number) {
  if (game.phase !== 'playing' || game.time === 'none' || remaining(game, game.turn, now) > 0) return false
  const winner = other(game.turn)
  const draw = noMatingMaterial(new Chess(position(game)), winner)
  finish(game, draw ? { winner: null, reason: 'timeMaterial' } : { winner, reason: 'timeout' }, now)
  markChanged(game, now)
  return true
}

const repetitionKey = (fen: string) => fen.split(' ', 4).join(' ')
function repeats(game: Game) {
  const key = repetitionKey(position(game))
  let count = repetitionKey(DEFAULT_POSITION) === key ? 1 : 0
  for (const ply of game.moves) if (repetitionKey(ply.after) === key && ++count === 3) return true
  return false
}

export function markChanged(game: Game, now: number) {
  game.updated = now
  game.version++
}

export function movePiece(game: Game, input: MoveInput, now: number) {
  requireThat(game.phase === 'playing' && (game.time === 'none' || remaining(game, game.turn, now) > 0))
  const { from, to, promotion } = input
  requireThat(typeof from === 'string' && typeof to === 'string' && /^[a-h][1-8]$/.test(from)
    && /^[a-h][1-8]$/.test(to) && (promotion === undefined || ['q','b','n','r'].includes(promotion)),
    'Invalid squares or promotion.', 400)
  const chess = new Chess(position(game))
  let move: Move
  try { move = chess.move({ from, to, promotion }) }
  catch { throw new Fault('That move is not legal.') }
  requireThat(move.promotion === promotion, 'Promotion is only available on the last rank.', 400)
  const turn = game.turn
  const left = remaining(game, turn, now) + times[game.time].increment * 1000
  game.clocks = { ...game.clocks, [turn]: left }
  game.moves.push({ from, to, promotion, captured: move.captured, san: move.san, after: move.after,
    clocks: { ...game.clocks } })
  game.turn = chess.turn()
  game.started = now
  // An offer made on your turn stays open until the other player responds or moves.
  if (game.drawOffer !== turn) game.drawOffer = null
  if (chess.isCheckmate()) finish(game, { winner: turn, reason: 'mate' }, now)
  else if (chess.isStalemate()) finish(game, { winner: null, reason: 'stalemate' }, now)
  else if (chess.isInsufficientMaterial()) finish(game, { winner: null, reason: 'material' }, now)
  else if (repeats(game)) finish(game, { winner: null, reason: 'repetition' }, now)
  else if (chess.isDrawByFiftyMoves()) finish(game, { winner: null, reason: 'fifty' }, now)
}

function rematch(room: Room, now: number) {
  const g = room.game
  const { w, b } = g.players
  room.seats = { w: room.seats.b, b: room.seats.w }
  g.players = { w: b, b: w }
  g.ending = null
  g.phase = 'playing'
  g.started = now
  g.clocks = initialClocks(g.time)
  g.turn = 'w'
  g.moves = []
  g.drawOffer = null
  g.rematchOffer = null
  g.round++
}

/** The caller commits this private copy with a compare-and-swap on version. */
export function command(room: Room, identity: string, cmd: Command, now: number) {
  const g = room.game
  const role = roleOf(room, identity)
  const { mode, phase, turn } = g
  requireThat(cmd && typeof cmd.action === 'string', 'Missing action.', 400)
  requireThat(role !== 'watch', 'Spectators cannot change the game.', 403)
  if (cmd.action === 'join') {
    requireThat(phase === 'waiting' && isSeat(role) && !g.joined[role], 'Your seat is already occupied.')
    if (!g.players[role].agent) g.players[role] = readProfile(cmd.profile)
    g.joined[role] = true
    if (g.joined.w && g.joined.b) {
      g.phase = 'playing'
      g.started = now
    }
    markChanged(g, now)
    return
  }
  const playing = isSeat(role) && g.joined[role] || mode === 'local'
  switch (cmd.action) {
    case 'move':
      requireThat(playing && (mode === 'local' || role === turn), 'Wait for your turn.', 403)
      movePiece(g, cmd, now)
      break
    case 'undo':
      requireThat(mode === 'local' && phase === 'playing' && g.moves.length, 'There are no moves to take back.')
      g.moves.pop()
      g.turn = other(turn)
      g.clocks = { ...(g.moves.at(-1)?.clocks ?? initialClocks(g.time)) }
      g.started = now
      break
    case 'resign':
      requireThat(phase === 'playing' && playing)
      finish(g, { winner: other(isSeat(role) ? role : turn), reason: 'resign' }, now)
      break
    case 'stop':
      requireThat(identity === room.owner && (phase === 'waiting' || mode === 'bots' && phase !== 'ended'))
      finish(g, { winner: null, reason: phase === 'waiting' ? 'cancel' : 'stopped' }, now)
      break
    case 'draw':
      requireThat(phase === 'playing' && playing)
      if (mode === 'local' || g.drawOffer && g.drawOffer !== role)
        finish(g, { winner: null, reason: 'agreement' }, now)
      else {
        requireThat(!g.drawOffer && isSeat(role))
        g.drawOffer = role
      }
      break
    case 'decline':
      requireThat(g.drawOffer && playing)
      g.drawOffer = null
      break
    case 'pause':
      requireThat(role === 'host' && phase === 'playing')
      g.clocks[turn] = remaining(g, turn, now)
      g.phase = 'paused'
      break
    case 'resume':
      requireThat(role === 'host' && phase === 'paused')
      g.phase = 'playing'
      g.started = now
      break
    case 'rematch':
      requireThat(phase === 'ended' && playing && !['cancel', 'stopped'].includes(g.ending!.reason))
      if (mode !== 'local' && !g.rematchOffer && isSeat(role)) g.rematchOffer = role
      else {
        requireThat(g.rematchOffer !== role)
        rematch(room, now)
      }
      break
    case 'declineRematch':
      requireThat(g.rematchOffer && playing)
      g.rematchOffer = null
      break
    default: throw new Fault('Unknown action.')
  }
  markChanged(g, now)
}
