import { Chess } from 'chess.js'
import { lineMoves } from './study.ts'
import type { Study } from './study.ts'
import type { Report } from './engine.ts'

export function annotatedPgn(study:Study, report:Report) {
  const game = new Chess(study.moves[0].before)
  const result = study.result === 'White wins' ? '1-0' : study.result === 'Black wins' ? '0-1' : study.result === 'Draw' ? '1/2-1/2' : '*'
  const tags = {Event:'Rookery game review', White:study.players.w.name, Black:study.players.b.name,
    Result:result, Annotator:'Rookery with Stockfish 19 Lite'}
  for (const [tag,value] of Object.entries(tags)) game.setHeader(tag,value.replace(/["\\\r\n]/g,''))
  study.moves.forEach((m,i) => {
    game.move(m)
    const {grade,reason} = report.verdicts[i]
    const {cp,mate} = report.positions[i+1]
    const score = mate === undefined ? (cp / 100).toFixed(2) : '#' + (cp<0?'-':'') + mate
    const alt = report.positions[i].pv
    const idea = m.lan === alt[0] ? '' : ' Best line ' + lineMoves(m.before,alt).map(l => l.san).join(' ') + '.'
    game.setComment(grade+'. '+reason+idea+(mate === 0 ? '' : ' [%eval '+score+']'))
  })
  return game.pgn({maxWidth:90})+'\n'
}

export function downloadReview(study:Study,report:Report) {
  const url = URL.createObjectURL(new Blob([annotatedPgn(study,report)],{type:'application/x-chess-pgn'}))
  const link = document.createElement('a')
  link.href=url
  link.download='Rookery-analysis.pgn'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
