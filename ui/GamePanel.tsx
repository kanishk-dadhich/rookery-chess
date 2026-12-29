import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeftRight, ChartNoAxesCombined, Check, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Clipboard, Copy, Download, Eye, Flag, Handshake, Keyboard, Link2, Pause, Play, Plus, QrCode, RotateCcw, Share2, Square, Trophy } from 'lucide-react'
import type { Color } from 'chess.js'
import { canMove, isInvited, isSeat, modeText, outcome, reasonText, sideText, timeText } from '../shared/model.ts'
import type { Profile } from '../shared/model.ts'
import { gameLink } from './useGame.ts'
import type { Match } from './useGame.ts'
import { ActionButton, Avatar, Sprig } from './common.tsx'
import type { ModalName } from './Header.tsx'
import { copy, exportPgn, fenFor, legal, parseMove } from './moves.ts'

export function Links({m}:{m:Match}){
  const g=m.game!
  const [copied,set]=useState(''),[qr,show]=useState(''),[fallback,manual]=useState('')
  const invites=m.access?.invites
  async function save(text:string,label:string){
    if(await copy(text)){set(label);window.setTimeout(()=>set(''),2100)}
    else manual(text)
  }
  return <div className="link-list">
    {(['w','b','watch'] as const).map(side=>{
      const watch=side==='watch'
      const agent=!watch&&g.players[side].agent
      const key=watch?'':invites?.[g.round%2===1?side:side==='w'?'b':'w']
      if(!watch&&!key)return null
      const url=gameLink(g.id,key)
      const label=watch?'Watch game':g.players[side].name
      const done=copied===side
      const prompt=agent?'Play a full game of chess as '+agent+' ('+sideText[side]+') in your interactive browser. Open this private player link and join your seat.\n'+url+'\nKeep the link private. Wait for both seats to join. On each of your turns choose your own legal move using the legal move buttons, notation input or chess tools. When it is not your turn, use chess_wait if available or wait for the page to update, then continue until the result. If you cannot control a browser, say so.':''
      return <div className={'link-row'+(watch?' watch':'')} key={side}>
        <div className="line">{watch?<Eye/>:<Avatar person={g.players[side]}/>}
          <div className="grow"><strong>{label}</strong><small>{watch?'View only':sideText[side]+' · '+(g.joined[side]?'Joined':'Waiting')}</small></div>
          <ActionButton label={'Show QR for '+label} onClick={()=>show(qr===side?'':side)}><QrCode/></ActionButton>
          <button className="small-copy" onClick={()=>save(url,side)} aria-label={'Copy '+label+' link'}>
            {done?<Check/>:<Link2/>}{done?'Copied':'Copy link'}
          </button>
        </div>
        {qr===side&&<div className="qr"><QRCodeSVG value={url} size={152} marginSize={2}/><input readOnly aria-label={label+' URL'} value={url} onFocus={e=>e.target.select()}/></div>}
        {agent&&<button className="text-button prompt" onClick={()=>save(prompt,side+'-prompt')}><Clipboard/>{copied===side+'-prompt'?'Prompt copied':'Copy prompt for '+agent}</button>}
      </div>
    })}
    {fallback&&<textarea readOnly aria-label="Copy manually" value={fallback} onFocus={e=>e.target.select()}/>}
  </div>
}

export function MoveForm({m,close}:{m:Match,close?:()=>void}) {
  const g=m.game!,[text,input]=useState(''),[err,warn]=useState(''),[done,set]=useState(false)
  async function send(str:string){
    const move=parseMove(g,str)
    if(!move){warn('Choose a legal move from the list.');return}
    if(await m.act({action:'move',...move})){input('');warn('');close?.()}
  }
  return <div className="move-form">
    <form onSubmit={e=>{e.preventDefault();void send(text)}}>
      <input value={text} onChange={e=>input(e.target.value)} aria-label="Chess move" autoComplete="off" spellCheck={false} placeholder="Move, e.g. e4 or e2e4" autoFocus={!!close}/>
      <button className="primary" disabled={m.busy||!text.trim()}>Move</button>
    </form>
    {err&&<p className="error">{err}</p>}
    <div className="line"><strong className="grow">Legal moves</strong>
      <button className="text-button" onClick={async()=>{set(await copy(fenFor(g)));setTimeout(()=>set(false),1500)}}><Copy/>{done?'Copied':'Copy FEN'}</button>
    </div>
    <div className="legal-list">{legal(g).map(x=><button key={x.lan} disabled={m.busy} onClick={()=>send(x.lan)}>{x.san} <small>{x.lan}</small></button>)}</div>
  </div>
}

export function Waiting({m,profile,home,show}:{m:Match,profile:Profile,home:()=>void,show:(x:ModalName)=>void}) {
  const g=m.game!
  if(isInvited(g)&&isSeat(g.role)){
    const seat=g.players[g.role]
    return <section className="panel waiting">
      <div className="panel-heading"><h1>Game invite</h1><Sprig/></div>
      <div className="join-person"><Avatar person={seat.agent?seat:profile}/><h2>{seat.agent||profile.name}</h2>
        <span>{sideText[g.role]} · {timeText(g.time)}</span></div>
      <p>Join as {sideText[g.role]}. {g.role==='w'?'You make the first move.':'White moves first.'} The game begins when both players join.</p>
      {!seat.agent&&<button className="text-button" onClick={()=>show('profile')}>Edit guest profile</button>}
      <button className="primary wide-button" disabled={m.busy} onClick={()=>m.act({action:'join',profile})}>Join as {seat.agent||sideText[g.role]}</button>
    </section>
  }
  return <section className="panel waiting">
    <div className="panel-heading"><h1>{g.owner?(g.mode==='bots'?'Invite players':'Invite opponent'):'Waiting for players'}</h1><Sprig/></div>
    {g.owner?<p>{g.mode==='online'?'Send the player link to your friend.':g.mode==='bots'?'Send each AI its own prompt in a chat with interactive browser access.':'Send the prompt to '+(g.players.w.agent||g.players.b.agent)+' in a chat with interactive browser access.'} The game starts when both players join.</p>
      :<p>{g.role==='watch'?'You’re watching this game.':'You’re playing '+sideText[g.role as Color]+'.'} This board updates automatically when the other player joins.</p>}
    <Links m={m}/>
    <span className="waiting-note" role="status"><i/>{Object.values(g.joined).filter(Boolean).length} of 2 players ready</span>
    {g.owner?<button className="text-button muted" onClick={()=>show('stop')}>Cancel invitation</button>:<button className="text-button" onClick={home}>New game</button>}
  </section>
}

export function GamePanel({m,at,review,show,flip,home,analyze}:{m:Match,at:number,review:(x:number)=>void,show:(x:ModalName)=>void,flip:()=>void,home:()=>void,analyze:()=>void}) {
  const g=m.game!,{role,ending,moves}=g
  const list=useRef<HTMLDivElement>(null)
  const length=moves.length
  const turn=canMove(g),live=at===length,paused=g.phase==='paused'
  const agent=isSeat(role)&&g.players[role].agent
  const participant=isSeat(role)||role==='host'&&g.mode==='local'
  const caption=ending?outcome(ending):paused?'Game paused':!live?'Reviewing moves':turn&&isSeat(role)?'Your move':sideText[g.turn]+' to move'
  const check=/\+$/.test(moves.at(-1)?.san??'')
  useEffect(()=>{
    const active=list.current?.querySelector<HTMLElement>('[aria-current]')
    const box=list.current
    if(active&&box)box.scrollTop=active.offsetTop-box.clientHeight/2
  },[at,length])
  return <section className="panel active-panel">
    <div className="line status-row"><span className="grow">{modeText[g.mode]} · {timeText(g.time)}</span>
      <ActionButton label="Flip board" onClick={flip}><ArrowLeftRight/></ActionButton>
      {g.mode!=='local'&&<ActionButton label="Share game" onClick={()=>show('share')}><Share2/></ActionButton>}
      <ActionButton label="Download PGN" onClick={()=>exportPgn(g)}><Download/></ActionButton>
    </div>
    <div className="result-line" role="status"><h1>{ending&&ending.winner&&<Trophy/>}{caption}</h1>
      {ending?<p>{reasonText[ending.reason]===caption?'Game over':reasonText[ending.reason]}</p>:
      <p>{role==='watch'?'Watching':role==='host'?(g.mode==='bots'?'Host':'Pass & play'):'Playing '+sideText[role]}{check&&' · Check'}{!live&&' · Move '+Math.ceil(at/2)}</p>}
    </div>
    {g.drawOffer&&participant&&<div className="notice line">{role===g.drawOffer?'Draw offered':'Draw offer'}
      {role!==g.drawOffer&&<button disabled={m.busy} onClick={()=>m.act({action:'draw'})}>Accept</button>}
      <button disabled={m.busy} onClick={()=>m.act({action:'decline'})}>{role===g.drawOffer?'Cancel':'Decline'}</button></div>}
    {agent&&turn&&live&&<MoveForm m={m}/>}
    {agent&&<details className="position"><summary>Position (FEN)</summary><code>{fenFor(g)}</code></details>}
    <div className="notation">
      <div className="line notation-head"><strong className="grow">Moves</strong>{turn&&live&&!agent&&<button className="text-button" onClick={()=>show('moves')}><Keyboard/>Type move</button>}</div>
      <div className={'moves'+(agent&&turn?' short':'')} ref={list}>
        {!length&&<span className="empty">No moves yet</span>}
        {Array.from({length:Math.ceil(length/2)},(_,i)=><div className="move-pair" key={i}><span>{i+1}.</span>
          {[2*i,2*i+1].map(index=>moves[index]&&<button key={index} aria-current={index+1===at?'step':undefined} onClick={()=>review(index+1)}>{moves[index].san}</button>)}
        </div>)}
      </div>
      <div className="move-nav">
        <ActionButton label="First position" disabled={!at} onClick={()=>review(0)}><ChevronFirst/></ActionButton>
        <ActionButton label="Previous move" disabled={!at} onClick={()=>review(at-1)}><ChevronLeft/></ActionButton>
        <ActionButton label="Next move" disabled={live} onClick={()=>review(at+1)}><ChevronRight/></ActionButton>
        <ActionButton label="Last position" disabled={live} onClick={()=>review(length)}><ChevronLast/></ActionButton>
      </div>
    </div>
    {!live&&<button className="secondary" onClick={()=>review(length)}>{ending?'Final position':'Back to live game'}</button>}
    {ending&&length>0&&<button className="analyze-game" onClick={analyze}><ChartNoAxesCombined/>Analyze game</button>}
    {ending?<div className="round-end">
      {participant&&ending.reason!=='cancel'&&ending.reason!=='stopped'&&<>
        {g.rematchOffer!==role&&<button className="primary" disabled={m.busy} onClick={()=>m.act({action:'rematch'})}>{g.rematchOffer?'Accept rematch':'Rematch'}</button>}
        {g.rematchOffer&&<button className="secondary" disabled={m.busy} onClick={()=>m.act({action:'declineRematch'})}>{g.rematchOffer===role?'Cancel rematch':'Decline'}</button>}
      </>}
      <button className="secondary" onClick={home}><Plus/>New game</button>
    </div>:<>
      <div className="match-buttons">
        {role==='host'&&<button disabled={m.busy} onClick={()=>m.act({action:paused?'resume':'pause'})}>{paused?<Play/>:<Pause/>}{paused?'Resume':'Pause'}</button>}
        {g.mode==='local'&&role==='host'&&<button disabled={m.busy||!length||paused} onClick={()=>m.act({action:'undo'})}><RotateCcw/>Undo</button>}
        {participant&&<>
          <button disabled={m.busy||paused||!!g.drawOffer} onClick={()=>show('draw')}><Handshake/>Draw</button>
          <button disabled={m.busy||paused} onClick={()=>show('resign')}><Flag/>Resign</button></>}
        {g.mode==='bots'&&role==='host'&&<button disabled={m.busy} onClick={()=>show('stop')}><Square/>Stop</button>}
      </div>
      {!agent&&<button className="text-button" onClick={()=>show('new')}><Plus/>New game</button>}
    </>}
  </section>
}

