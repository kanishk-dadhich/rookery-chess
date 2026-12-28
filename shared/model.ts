import type { Color, PieceSymbol, Square } from 'chess.js'

export const times = {
  '1':   { minutes: 1, increment: 0, label: 'Bullet' },
  '3':   { minutes: 3, increment: 0, label: 'Blitz' },
  '3+2': { minutes: 3, increment: 2, label: 'Blitz' },
  '5':   { minutes: 5, increment: 0, label: 'Blitz' },
  '5+3': { minutes: 5, increment: 3, label: 'Blitz' },
  '10':  { minutes: 10, increment: 0, label: 'Rapid' },
  '15+10': { minutes: 15, increment: 10, label: 'Rapid' },
  '30':  { minutes: 30, increment: 0, label: 'Rapid' },
  '60':  { minutes: 60, increment: 0, label: 'Classical' },
  none:  { minutes: 0, increment: 0, label: 'Untimed' },
} as const
export type Time = keyof typeof times
export const timeOptions: Time[] = ['1','3','3+2','5','5+3','10','15+10','30','60','none']
export const timeText = (key: Time) => {
  const { minutes, increment } = times[key]
  if (!minutes) return 'Unlimited'
  return minutes + ' min' + (increment ? ' + ' + increment + ' sec' : '')
}
export const agents = ['ChatGPT', 'Claude'] as const
export type Agent = typeof agents[number]
export const opponentAgent = (agent: Agent) => agent === 'ChatGPT' ? 'Claude' : 'ChatGPT'
export const modes = ['solo','local','online','bots'] as const
export type Mode = typeof modes[number]
export const modeText = { solo: 'vs AI', local: 'Pass & play', online: 'vs Friend', bots: 'AI vs AI' }
export const sideText = { w: 'White', b: 'Black' } as const
export const pieceNames = { p: 'Pawn', r: 'Rook', n: 'Knight', b: 'Bishop', q: 'Queen', k: 'King' }
export const other = (color: Color): Color => color === 'w' ? 'b' : 'w'
export type Side = Color | 'random'
export type Role = Color | 'host' | 'watch'
export type Promotion = 'q' | 'b' | 'r' | 'n'
export type Pair<T> = Record<Color, T>
export type Profile = { name: string, avatar: number }
export type Player = Profile & { agent?: Agent }
export const initialProfile: Profile = { name: 'Guest', avatar: 1 }
export const botPlayer = (agent: Agent): Player => ({ name: agent, avatar: agent === 'ChatGPT' ? 2 : 0, agent })
export const secondPlayer: Player = { name: 'Guest 2', avatar: 3 }
export const avatarCount = 6
export const validName = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.'-]{0,19}$/u
export const validId = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/
export const defaultSetup = {
  mode: 'solo', side: 'w', time: '10', agent: 'ChatGPT',
} satisfies Omit<Setup, 'profile'>
export type Setup = {
  mode: Mode
  side: Side
  time: Time
  profile: Profile
  agent: Agent
}
export const reasonText = {
  mate: 'Checkmate',
  stalemate: 'Stalemate',
  material: 'Insufficient material',
  repetition: 'Threefold repetition',
  fifty: 'Fifty-move rule',
  agreement: 'Draw by agreement',
  resign: 'Resignation',
  timeout: 'Time ran out',
  timeMaterial: 'Time ran out with insufficient material',
  cancel: 'Invitation cancelled',
  stopped: 'Game stopped',
}
export type Ending = { winner: Color | null, reason: keyof typeof reasonText }
export type Ply = {
  from: Square
  to: Square
  san: string
  promotion?: PieceSymbol
  captured?: PieceSymbol
  after: string
  clocks: Pair<number>
}
export type Phase = 'waiting' | 'playing' | 'paused' | 'ended'
export type Summary = {
  id: string
  mode: Mode
  players: Pair<Player>
  time: Time
  phase: Phase
  ending: Ending | null
  created: number
  updated: number
  role: Role
  length: number
}
export type Game = Omit<Summary, 'role' | 'length'> & {
  version: number
  moves: Ply[]
  turn: Color
  clocks: Pair<number>
  started: number
  joined: Pair<boolean>
  round: number
  drawOffer: Color | null
  rematchOffer: Color | null
}
export type View = Game & {
  role: Role
  owner: boolean
  now: number
}
export type MoveInput = { from: Square, to: Square, promotion?: Promotion }
export type Command =
  | { action: 'join', profile: Profile }
  | { action: 'move' } & MoveInput
  | { action: 'resign' | 'stop' | 'draw' | 'decline' | 'undo' | 'pause' | 'resume'
      | 'rematch' | 'declineRematch' }

export function remaining(game: Game, side: Color, now: number): number {
  const running = game.time !== 'none' && game.phase === 'playing' && game.turn === side
  return Math.max(0, game.clocks[side] - (running ? Math.max(0, now - game.started) : 0))
}
export const uci = (move: Ply) => move.from + move.to + (move.promotion ?? '')
export const isSeat = (role: Role): role is Color => role === 'b' || role === 'w'
export const canMove = (game: View): boolean =>
  game.phase === 'playing' && (game.role === game.turn || game.role === 'host' && game.mode === 'local')

export function outcome(ending: Ending): string {
  if (ending.winner) return sideText[ending.winner] + ' wins'
  if (ending.reason === 'cancel' || ending.reason === 'stopped') return reasonText[ending.reason]
  return 'Draw'
}


export type Access = { key: string, invites?: Partial<Pair<string>> }
export const validKey = /^[a-f0-9]{48}$/
export const isInvited = (g: View) => g.phase === 'waiting' && isSeat(g.role) && !g.joined[g.role]
export type RequestBody =
  | { type: 'create', setup: Setup }
  | { type: 'read', id: string, key: string, version?: number }
  | { type: 'act', id: string, key: string, version: number, command: Command }
export type Update = { view: View, access?: Access }
export type Reply = Update | { unchanged: true, now: number }
export const makeSummary = (g: View): Summary => {
  const { id, mode, time, players, phase, ending, created, updated, role, moves } = g
  return { id, mode, time, players, phase, ending, created, updated, role, length: moves.length }
}

export function playersFor(setup: Setup, side: Color): Pair<Player> {
  const players: Pair<Player> = { w: setup.profile, b: setup.profile }
  if (setup.mode === 'bots') {
    players[side] = botPlayer(setup.agent)
    players[other(side)] = botPlayer(opponentAgent(setup.agent))
  } else if (setup.mode === 'solo') players[other(side)] = botPlayer(setup.agent)
  else players[other(side)] = setup.mode === 'local' ? secondPlayer : { name: 'Friend', avatar: 3 }
  return players
}
