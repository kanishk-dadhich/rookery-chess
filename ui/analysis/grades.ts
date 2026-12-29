import { Chess } from 'chess.js'
import type { Move, PieceSymbol } from 'chess.js'
import { pieceNames, sideText } from '../../shared/model.ts'

// All scores are relative to White. A mate also carries its distance in moves.
// Distance zero means the game ended on the board.
export type Score = { cp: number, mate?: number }
export type Evaluation = Score & {
  pv: string[]
  depth: number
  second?: Score
  terminal?: 'draw' | 'mate'
}
export type Grade = 'Brilliant' | 'Best' | 'Forced' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder'
export const glyph: Record<Grade,string> = {
  Brilliant:'!!', Best:'★', Forced:'→', Good:'✓', Inaccuracy:'?!', Mistake:'?', Blunder:'??'
}
export type Verdict = { grade: Grade, reason:string }
const price: Record<PieceSymbol, number> = {p:1,n:3,b:3,r:5,q:9,k:0}

export function displayEval(s: Score) {
  if (s.mate === 0) return 'Mate'
  const sign = s.cp < 0 ? '−' : s.cp > 0 ? '+' : ''
  return sign + (s.mate !== undefined ? 'M' + s.mate : (Math.abs(s.cp)/100).toFixed(2))
}

function materialGain(m: Move) {
  return (m.captured ? price[m.captured] : 0) + (m.promotion ? price[m.promotion]-1 : 0)
}

// Look for a newly exposed piece or a moved piece the opponent can legally
// take. Discount what was won on this move and any immediate recapture.
export function sacrifice(m: Move) {
  const before = new Chess(m.before), after = new Chess(m.after)
  const gain = materialGain(m)
  const takes = after.moves({verbose:true})
    .filter(r => r.captured && r.captured !== 'p' && price[r.captured] - gain >= 2)
    .sort((a,b) => price[b.captured!] - price[a.captured!])
  for (const take of takes) {
    if (take.to !== m.to && before.isAttacked(take.to,take.color)) continue
    after.move(take)
    const recapture = after.moves({verbose:true}).some(reply =>
      reply.to === take.to && price[take.captured!] - gain - materialGain(reply) < 2)
    after.undo()
    if (!recapture) return { piece:pieceNames[take.captured!].toLowerCase(), square:take.to, take:take.san }
  }
}

// Compress large advantages so losing a few pawns in a completely won or
// lost position doesn't carry the same weight as losing them in an even game.
export const balance = (cp:number) => Math.tanh(cp / 410)

export function gradeMove(m: Move, before: Evaluation, after: Evaluation, reply?:Move, following?:Evaluation): Verdict {
  const side = m.color === 'w' ? 1 : -1
  const start = side * before.cp, end = side * after.cp
  const top = before.pv[0] === m.lan
  const player = sideText[m.color], opponent = m.color === 'w' ? 'Black' : 'White'
  const forced = !before.second && new Chess(m.before).moves().length === 1
  if (after.terminal === 'mate') return {grade:'Best',reason:player+' delivers checkmate.'}
  if (forced) return {grade:'Forced',reason:'This was the only legal move.'}
  if (top) {
    const uniqueMate = before.mate !== undefined && start > 0 && before.second?.mate === undefined
    const gap = before.second ? start - side * before.second.cp : 0
    if (before.second && start >= -30 && end >= -50 && (uniqueMate || (gap >= 75 && before.mate === undefined))) {
      const offer = sacrifice(m)
      if (offer) {
        if (reply?.san === offer.take && following?.mate && side * following.cp > 0 && !uniqueMate) {
          return {grade:'Brilliant',reason:'If '+opponent+' takes the '+offer.piece+' with '+offer.take+', '+player+' has mate in '+following.mate+'.'}
        }
        return {grade:'Brilliant', reason:player+' offers the '+offer.piece+' on '+offer.square+
          (uniqueMate ? ' to force mate in '+before.mate+'.' : '. The next best move scores '+(gap/100).toFixed(2)+' points lower.')}
      }
    }
    return {grade:'Best',reason:after.terminal === 'draw' ? 'This secures a draw.' :
      after.mate !== undefined && end > 0 ? player+' can force mate in '+after.mate+'.' :
        'This is Stockfish’s top choice.'}
  }
  const swing = balance(start) - balance(end)
  const loss = start - end
  const mateAllowed = after.mate !== undefined && end < 0 && !(before.mate !== undefined && start < 0)
  const missedMate = before.mate !== undefined && start > 0 && !(after.mate !== undefined && end > 0)
  if ((mateAllowed && start >= -400) || (loss >= 180 && swing >= .31)) {
    let refutation = ''
    if (mateAllowed && after.pv[0]) {
      try {refutation = new Chess(m.after).move(after.pv[0]).san} catch {}
    }
    const reason = mateAllowed ? after.mate === 1 && refutation ? opponent+' can checkmate with '+refutation+'.' :
      opponent+' can force mate in '+after.mate+(refutation?' starting with '+refutation:'')+'.' :
      missedMate ? player+' misses a forced mate.' : after.terminal === 'draw' ? player+' gives up a winning position for a draw.' :
      start > 80 && end < -80 ? 'The advantage switches to '+opponent+'.' :
        end < -130 ? 'This gives '+opponent+' a decisive advantage.' : player+' loses a clear advantage.'
    return {grade:'Blunder',reason}
  }
  if (loss >= 95 && swing >= .18) return {grade:'Mistake', reason:missedMate ? 'There was a forced mate here.' : 'This makes the position considerably harder for '+player+'.'}
  if (loss >= 50 && swing >= .095) return {grade:'Inaccuracy',reason:'A stronger move was available for '+player+'.'}
  return {grade:'Good',reason:missedMate ? player+' still has the advantage but missed a forced mate.' :
    after.terminal === 'draw' ? 'The game ends in a draw.' : 'This keeps the evaluation close to the best line.'}
}
