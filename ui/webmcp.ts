import { useEffect, useRef } from 'react'
import { canMove, isInvited, sideText } from '../shared/model.ts'
import type { Profile } from '../shared/model.ts'
import type { Match } from './useGame.ts'
import { fenFor, legal, parseMove } from './moves.ts'

type Registry = {registerTool:(tool:{name:string,description:string,inputSchema:object,execute:(args:Record<string,string>)=>Promise<unknown>,annotations?:object},opts:{signal:AbortSignal})=>void|Promise<void>}
export function useAgent(m:Match,profile:Profile){
  const latest=useRef({m,profile})
  latest.current={m,profile}
  useEffect(()=>{
    const registry=(document as unknown as {modelContext?:Registry}).modelContext ??
      (navigator as unknown as {modelContext?:Registry}).modelContext
    if(!m.game||typeof registry?.registerTool!=='function')return
    const stopper=new AbortController()
    function state(g=latest.current.m.game){
      if(!g)return {error:'No game open'}
      return {role:g.role,phase:g.phase,canJoin:isInvited(g),turn:sideText[g.turn],yourTurn:canMove(g),fen:fenFor(g),
        moves:g.moves.map(p=>p.san),legalMoves:legal(g).map(x=>x.lan),result:g.ending}
    }
    const empty={type:'object',properties:{},additionalProperties:false}
    const tools=[
      {name:'chess_state',description:'Get the current position, your color and your legal moves.',inputSchema:empty,annotations:{readOnlyHint:true},execute:async()=>state()},
      {name:'chess_wait',description:'Wait up to 15 seconds for your turn, then read the board. Repeat if still waiting.',inputSchema:empty,annotations:{readOnlyHint:true},execute:async()=>{
        for(let i=0;i<30&&!stopper.signal.aborted;i++){
          const g=latest.current.m.game
          if(!g||canMove(g)||isInvited(g)||g.ending||g.drawOffer||g.role==='watch')break
          await new Promise(resolve=>window.setTimeout(resolve,500))
        }
        return state()
      }},
      {name:'chess_join',description:'Join the chess game in the player seat from this invite.',inputSchema:empty,execute:async()=>{
        const {m,profile}=latest.current
        if(!m.game||!isInvited(m.game))return state()
        return state(await m.act({action:'join',profile}))
      }},
      {name:'chess_move',description:'Play one legal chess move on your turn using UCI or SAN, for example e2e4 or Nf3.',inputSchema:{type:'object',properties:{move:{type:'string'}},required:['move'],additionalProperties:false},execute:async(args:Record<string,string>)=>{
        const {m}=latest.current
        const move=m.game&&typeof args?.move==='string'&&parseMove(m.game,args.move)
        if(!move)return {...state(),error:'Illegal move or not your turn'}
        return state(await m.act({action:'move',...move}))
      }}
    ]
    for(const tool of tools){try{Promise.resolve(registry.registerTool(tool,{signal:stopper.signal})).catch(()=>{})}catch{}}
    return ()=>stopper.abort()
  },[m.game?.id])
}

