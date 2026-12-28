import { Chess, DEFAULT_POSITION } from 'chess.js'
import { canMove, uci } from '../shared/model.ts'
import type { View, MoveInput } from '../shared/model.ts'
export function fenFor(g:View){return g.moves.at(-1)?.after ?? DEFAULT_POSITION}
export function legal(g:View) {
  return canMove(g)?new Chess(fenFor(g)).moves({verbose:true}):[]
}
export function parseMove(g:View,s:string):MoveInput|undefined {
  const text=s.trim().replace(/0/g,'O').replace(/[+#]$/,'')
  const move=legal(g).find(m=>m.lan===text.toLowerCase()||m.san.replace(/[+#]$/,'')===text)
  if(!move)return
  return {from:move.from,to:move.to,promotion:move.promotion as MoveInput['promotion']}
}
export function exportPgn(g:View){
  const chess=new Chess()
  const result=!g.ending||['cancel','stopped'].includes(g.ending.reason)?'*':g.ending.winner==='w'?'1-0':g.ending.winner==='b'?'0-1':'1/2-1/2'
  const tags={Event:'Rookery Chess',Site:'Rookery',Date:new Date(g.created).toISOString().slice(0,10).replaceAll('-','.'),
    Round:String(g.round),White:g.players.w.name,Black:g.players.b.name,Result:result}
  for(const [tag,value] of Object.entries(tags))chess.setHeader(tag,value)
  for(const ply of g.moves)chess.move(uci(ply))
  const url=URL.createObjectURL(new Blob([chess.pgn({maxWidth:80})+'\n'],{type:'application/x-chess-pgn'}))
  const a=document.createElement('a');a.href=url;a.download='Rookery-'+g.id+'-'+g.round+'.pgn';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export async function copy(text:string) {
  try {await navigator.clipboard.writeText(text);return true}
  catch{
    const box=document.createElement('textarea')
    box.value=text;box.style.cssText='position:fixed;top:0;left:0;opacity:0'
    const container=document.querySelector('dialog[open]')||document.body
    container.appendChild(box);box.select()
    let ok=false
    try{ok=document.execCommand('copy')}catch{}
    box.remove();return ok
  }
}

