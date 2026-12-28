import { useCallback, useEffect, useRef, useState } from 'react'
import { command, createRoom, expire, publicView } from '../server/rules.ts'
import type { Room } from '../server/rules.ts'
import { canMove, isInvited, makeSummary, validId, validKey } from '../shared/model.ts'
import type { Access, Command, Reply, RequestBody, Setup, Summary, View } from '../shared/model.ts'

const base = 'rookery.v1.'
export function get<T>(name:string,fallback:T):T {
  try { return JSON.parse(localStorage.getItem(base+name)??'null') ?? fallback }
  catch {return fallback}
}
export function put(name:string,value:unknown) {
  try {localStorage.setItem(base+name,JSON.stringify(value));return true} catch {return false}
}
type Entry={summary:Summary,access:Access}
type Active={id:string,access:Access,local?:Room}
export function recents(){return get<Entry[]>('games',[])}
export function gameLink(id:string,key='') {
  return location.origin+location.pathname+'?game='+id+(key ? '#seat='+key : '')
}
function save(view:View,a:Active){
  const others=recents().filter(e=>e.summary.id!==view.id || e.access.key!==a.access.key)
  if(a.local) put('local.'+a.id,a.local)
  if(view.role==='watch')return
  put('games',[{summary:makeSummary(view),access:a.access},...others].slice(0,60))
}
export function parseLink(raw:string):Active{
  const text=raw.trim()
  const url=new URL(validId.test(text.toUpperCase())?'?game='+text.toUpperCase():text,location.href)
  const id=url.searchParams.get('game')??''
  if(!validId.test(id))throw Error('Paste a complete game link.')
  const key=new URLSearchParams(url.hash.slice(1)).get('seat')??''
  if(key&&!validKey.test(key))throw Error('This player link is incomplete.')
  if(url.hash==='#host'){
    const match=recents().find(e=>e.summary.id===id&&e.access.invites)
    if(match)return {id,access:match.access,local:get<Room|undefined>('local.'+id,undefined)}
  }
  return {id,access:{key}}
}
class StaleVersion extends Error {}
export async function request(body:RequestBody):Promise<Reply>{
  const url=(document.querySelector<HTMLMetaElement>('meta[name=rookery-api]')?.content||'')+'/api/chess'
  const response=await fetch(url,{method:'POST',body:JSON.stringify(body),cache:'no-store',credentials:'omit',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
  const data=await response.json() as Reply & {error?:string}
  if(response.status===409)throw new StaleVersion(data.error??'The game changed.')
  if(!response.ok||data.error)throw Error(data.error||'Unable to contact the game server.')
  return data
}
function reason(e:unknown){return e instanceof Error&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'Can’t reach the game server. Check your connection and retry.'}

export function useGame(notify:(text:string)=>void) {
  const [game,set]=useState<View|null>(null), [busy,lock]=useState(false)
  const [loading,load]=useState(false),[problem,error]=useState('')
  const [offline,lost]=useState(false)
  const [offset,align]=useState(0)
  const active=useRef<Active|null>(null),view=useRef<View|null>(null),pending=useRef(false)
  const accept=useCallback((a:Active,r:Reply,sent:number)=>{
    if(active.current!==a)return
    lost(false)
    align(a.local?0:('view' in r?r.view.now:r.now) - (sent+Date.now())/2)
    if(!('view' in r)||view.current&&view.current.version>r.view.version)return
    error('')
    view.current=r.view
    set(r.view)
    save(r.view,a)
  },[])
  const refresh=useCallback(async(force=false)=>{
    const a=active.current
    if(!a||pending.current&&view.current)return
    const sent=Date.now()
    try{
      if(a.local){
        if(expire(a.local.game,sent))accept(a,{view:publicView(a.local,a.local.owner,sent)},sent)
      }else{
        const r=await request({type:'read',id:a.id,key:a.access.key,version:force?undefined:view.current?.version})
        accept(a,r,sent)
      }
    }catch(e){if(a===active.current){lost(true);if(!view.current)error(reason(e))}}
    finally{if(a===active.current)load(false)}
  },[accept])
  const open=useCallback((a:Active|null,push=true,initial?:View,sent=Date.now())=>{
    active.current=a;view.current=null;set(null);lost(false);error('');load(false);align(0)
    if(push)history.pushState({},'',a?a.access.invites?'?game='+a.id+'#host':gameLink(a.id,a.access.key):location.pathname)
    if(a){
      if(a.local){expire(a.local.game,Date.now());initial=publicView(a.local,a.local.owner,Date.now())}
      if(initial)accept(a,{view:initial},sent)
      else {load(true);void refresh(true)}
    }
    window.scrollTo(0,0)
  },[accept,refresh])
  useEffect(()=>{
    const route=()=>{try{open(new URLSearchParams(location.search).has('game')?parseLink(location.href):null,false)}
      catch(e){error(reason(e))}}
    route();window.addEventListener('popstate',route)
    return ()=>window.removeEventListener('popstate',route)
  },[open])
  useEffect(()=>{
    if(!game||game.mode==='local'&&game.phase!=='playing'||game.ending?.reason==='stopped'||game.ending?.reason==='cancel')return
    let timer:number
    let stopped=false
    const poll=async()=>{
      await refresh()
      if(!stopped)timer=window.setTimeout(poll,delay())
    }
    function delay(){
      if(offline)return 3500
      if(document.hidden)return game?.phase==='ended'?60000:8000
      if(game?.mode==='local')return 400
      if(game?.phase==='ended')return game.rematchOffer?1300:Date.now()-game.updated>300000?30000:3100
      if(game?.phase==='waiting')return 1350
      return game&&canMove(game)?2200:950
    }
    const wake=()=>{if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    timer=window.setTimeout(poll,delay())
    return ()=>{stopped=true;clearTimeout(timer);window.removeEventListener('online',wake);document.removeEventListener('visibilitychange',wake)}
  },[game,offline,refresh])
  async function start(setup:Setup){
    if(pending.current)return
    pending.current=true;lock(true)
    const sent=Date.now()
    try{
      if(setup.mode==='local'){
        const {room,access}=await createRoom(setup,sent)
        open({id:room.game.id,access,local:room})
      }else{
        const r=await request({type:'create',setup})
        if('view' in r&&r.access)open({id:r.view.id,access:r.access},true,r.view,sent)
      }
    }catch(e){notify(reason(e))}
    finally{lock(false);pending.current=false}
  }
  async function act(cmd:Command):Promise<View|null>{
    const a=active.current,g=view.current
    if(!a||!g)return null
    if(pending.current){notify('Waiting for the previous action to finish.');return null}
    pending.current=true;lock(true)
    const sent=Date.now()
    let failed=false
    try{
      if(a.local){
        if(!expire(a.local.game,sent))command(a.local,a.local.owner,cmd,sent)
        accept(a,{view:structuredClone(publicView(a.local,a.local.owner,sent))},sent)
      }else{
        const action={type:'act' as const,id:a.id,key:a.access.key,version:g.version,command:cmd}
        try {accept(a,await request(action),sent)}
        catch(e) {
          // Different players can join simultaneously. Rebase only the independent
          // join operation. A stale move must never be played on a new position.
          if(cmd.action!=='join'||!(e instanceof StaleVersion))throw e
          const fresh=await request({type:'read',id:a.id,key:a.access.key})
          if(!('view' in fresh))throw e
          if(isInvited(fresh.view)){
            const retry=Date.now()
            accept(a,await request({...action,version:fresh.view.version}),retry)
          }else accept(a,fresh,sent)
        }
      }
      return view.current
    }catch(e){notify(reason(e));failed=true;return null}
    finally{lock(false);pending.current=false;if(failed)void refresh(true)}
  }
  return {game,busy,problem,loading,offline,offset,start,act,refresh,open,
    access:active.current?.access,
    reload:()=>{try{open(parseLink(location.href),false)}catch(e){error(reason(e))}},
    restore:(entry:Entry)=>open({id:entry.summary.id,access:entry.access,local:get('local.'+entry.summary.id,undefined)})}
}
export type Match = ReturnType<typeof useGame>

