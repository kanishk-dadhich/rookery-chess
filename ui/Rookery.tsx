'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import type { Color } from 'chess.js'
import { Check, ChevronRight, LoaderCircle, X } from 'lucide-react'
import { canMove, defaultSetup, initialProfile, isSeat, modeText, other, outcome, playersFor, validName } from '../shared/model.ts'
import type { MoveInput, Profile, Setup } from '../shared/model.ts'
import { Header } from './Header.tsx'
import type { ModalName } from './Header.tsx'
import { Piece, PieceDefs } from './Piece.tsx'
import { Avatar, Dialog } from './common.tsx'
import { Board } from './Board.tsx'
import { PlayerBar } from './Players.tsx'
import { SetupPanel } from './Setup.tsx'
import { GamePanel, Waiting, Links, MoveForm } from './GamePanel.tsx'
import { get, parseLink, put, recents, useGame } from './useGame.ts'
import { useAgent } from './webmcp.ts'
import { Analysis } from './analysis/Analysis.tsx'
import { ImportDialog } from './analysis/ImportDialog.tsx'
import { example, studyMatch, studyPgn } from './analysis/study.ts'
import type { Study } from './analysis/study.ts'

const defaults={sound:true,hints:true,coords:true,animate:true,rotate:false,theme:'grove'}
type Settings=typeof defaults
let ctx:AudioContext|undefined
function sound(capture=false){
  try{
    ctx??=new AudioContext()
    const osc=ctx.createOscillator(),gain=ctx.createGain(), t=ctx.currentTime
    osc.type='triangle';osc.frequency.setValueAtTime(capture?480:700,t);osc.frequency.exponentialRampToValueAtTime(125,t+.063)
    gain.gain.setValueAtTime(.16,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.1)
    osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(t+.11)
  }catch{}
}

export default function Rookery(){
  const [setup,change]=useState<Setup>({...defaultSetup,profile:initialProfile})
  const [settings,update]=useState<Settings>(defaults)
  const [modal,show]=useState<ModalName|null>(null)
  const [review,setReview]=useState<{study:Study,id:number}|null>(null)
  const serial=useRef(0)
  const [toast,say]=useState('')
  const timer=useRef<number>(0)
  const notify=useCallback((msg:string)=>{say(msg);clearTimeout(timer.current);timer.current=window.setTimeout(()=>say(''),3500)},[])
  const m=useGame(notify),g=m.game
  useAgent(m,setup.profile)
  const [flipped,flip]=useState(false),[index,seek]=useState<number|null>(null)
  const prev=useRef('')
  const length=g?.moves.length??0, at=index===null?length:Math.min(index,length)
  const viewMoves=g?.moves.slice(0,at)??[]
  const fen=viewMoves.at(-1)?.after??DEFAULT_POSITION
  function prefs(p:Partial<Settings>){const obj={...settings,...p};update(obj);put('settings',obj)}
  useEffect(()=>{
    change(s=>({...s,profile:get('profile',initialProfile)}))
    update({...defaults,...get('settings',{}),animate:get('settings',{animate:!matchMedia('(prefers-reduced-motion: reduce)').matches}).animate})
  },[])
  useEffect(()=>{flip(false);seek(null);show(null);if(g)setReview(null)},[g?.id,g?.round])
  useEffect(()=>{
    const route=()=>{
      const params=new URLSearchParams(location.search)
      const demo=!params.has('game')&&params.get('analysis')==='demo'
      setReview(demo?{study:studyPgn(example,true),id:++serial.current}:null)
      show(null)
    }
    route()
    window.addEventListener('popstate',route)
    return ()=>window.removeEventListener('popstate',route)
  },[])
  useEffect(()=>{
    const hash=g?.id+'-'+g?.round
    if(prev.current===hash&&length&&settings.sound)sound(!!g?.moves.at(-1)?.captured)
    prev.current=hash
    if(g?.ending)show(null)
  },[g?.id,length,g?.phase])
  useEffect(()=>{document.title=(g&&canMove(g)?'Your turn · ':'')+'Rookery Chess'},[g])
  useEffect(()=>{
    if(!g||!matchMedia('(max-width: 900px)').matches)return
    if(g.phase==='waiting')document.querySelector('.waiting')?.scrollIntoView({block:'nearest'})
    else if(g.phase==='playing'||g.phase==='ended')document.querySelector('.play-area')?.scrollIntoView({block:'nearest'})
  },[g?.phase,g?.id])
  const close=()=>show(null)
  function home(){close();setReview(null);m.open(null);seek(null);flip(false)}
  function openReview(study:Study){
    close()
    if(!g && study.source==='demo' && !location.search)history.pushState({},'','?analysis=demo')
    if(!g && study.source!=='demo' && location.search==='?analysis=demo')history.replaceState({},'',location.pathname)
    setReview({study,id:++serial.current})
    window.scrollTo(0,0)
  }
  function analyzeGame(){
    if(g?.ending && g.moves.length)openReview(studyMatch(g))
  }
  function closeReview(){
    if(!g && location.search==='?analysis=demo')history.replaceState({},'',location.pathname)
    setReview(null)
    window.scrollTo(0,0)
  }
  const previewSide=setup.side==='b'?'b':'w'
  const players=g?.players??playersFor(setup,previewSide)
  let bottom:Color=g?(isSeat(g.role)?g.role:'w'):setup.mode==='bots'?'w':previewSide
  if(g?.mode==='local'&&settings.rotate)bottom=g.turn
  if(flipped)bottom=other(bottom)
  const bar=(side:Color)=><PlayerBar game={g} time={g?.time??setup.time} side={side} person={players[side]} moves={viewMoves}
    offset={m.offset} me={g?g.role===side:setup.mode!=='bots'&&side===previewSide}/>
  async function move(input:MoveInput){
    if(!g){
      if(setup.mode!=='local'){notify('Create a game and invite your opponent first.');return}
      await m.start(setup)
    }
    await m.act({action:'move',...input})
  }
  const blocked=()=>notify(at!==length?'Return to the latest position to move.':g?.phase==='waiting'?'Waiting for both players to join.':g?.role==='watch'||g?.mode==='bots'&&g.role==='host'?'You’re watching this game.':g?.ending?outcome(g.ending):g?.phase==='paused'?'The game is paused.':'Wait for your turn.')
  const prompt=modal==='stop'?(g?.phase==='waiting'?'Cancel invitation':'Stop game'):modal==='resign'?'Resign':modal==='draw'?(g?.mode==='local'?'Agree to a draw':'Offer a draw'):'New game'
  return <div className="shell" data-theme={settings.theme}>
    <PieceDefs/><img className="backdrop" src="./art/lake.webp" alt="" fetchPriority="high"/>
    <Header analyzing={!!review} profile={setup.profile} home={()=>g&&!g.ending?show('new'):home()} show={show} modal={modal}
      sound={settings.sound} toggle={()=>{if(!settings.sound)sound();prefs({sound:!settings.sound});notify(settings.sound?'Sound off':'Sound on')}}/>
    {review?<Analysis key={review.id} study={review.study} bottom={review.study.source==='match'?bottom:flipped?'b':'w'}
      flip={()=>flip(!flipped)} coords={settings.coords} animate={settings.animate} close={closeReview}/>:<main className="table">
      <section className="play-area" aria-label="Chess game">
        {bar(other(bottom))}
        <Board fen={fen} bottom={bottom} interactive={!m.busy&&!m.loading&&!m.problem&&(!g||canMove(g)&&at===length)}
          preview={!g} last={viewMoves.at(-1)} onMove={move} onBlocked={blocked}
          animate={settings.animate} coords={settings.coords} hints={settings.hints}/>
        {bar(bottom)}
      </section>
      {m.loading?<section className="panel waiting"><LoaderCircle className="spin"/> Opening game…</section>:
        m.problem?<section className="panel waiting"><h1>Can’t open game</h1><p>{m.problem}</p>
        <button className="primary" onClick={m.reload}>Retry</button><button className="secondary" onClick={home}>New game</button></section>:
        !g?<SetupPanel setup={setup} change={change} start={()=>m.start(setup)} busy={m.busy} join={()=>show('join')}/>:
        g.phase==='waiting'?<Waiting m={m} home={home} profile={setup.profile} show={show}/>:
        <GamePanel analyze={analyzeGame} m={m} at={at} review={x=>seek(x===length?null:x)} show={show} flip={()=>flip(!flipped)} home={home}/>}
    </main>}
    {modal==='analysis'&&<ImportDialog close={close} open={openReview} active={!!(m.loading||g&&!g.ending)} review={g?.ending&&length?analyzeGame:undefined}/>}
    {m.offline&&!m.problem&&<button className="offline" onClick={()=>m.refresh(true)}>Reconnecting… Retry</button>}
    {toast&&<div className="toast" role="status" onClick={()=>say('')}>{toast}<X/></div>}
    {modal==='share'&&g&&<Dialog title="Share game" onClose={close}><p>Send each player only their own link. Anyone with a player link can control that seat.</p><Links m={m}/></Dialog>}
    {modal==='moves'&&g&&<Dialog title="Make a move" onClose={close}>{canMove(g)?<MoveForm m={m} close={close}/>:<p>Wait for your turn.</p>}</Dialog>}
    {modal==='history'&&<Dialog title="My games" onClose={close}>
      {recents().length===0?<p>Games you play in this browser will appear here.</p>:<div className="recent">{recents().map(e=>{
        const s=e.summary
        return <button key={s.id+s.role} onClick={()=>{close();setReview(null);m.restore(e)}}>
          <Avatar person={s.players.w}/><div className="grow"><strong>{s.players.w.name} vs {s.players.b.name}</strong>
          <small>{modeText[s.mode]} · {s.ending?outcome(s.ending):s.phase} · {new Date(s.updated).toLocaleDateString()}</small></div><ChevronRight/>
        </button>})}</div>}
      <button className="primary" onClick={home}>New game</button>
    </Dialog>}
    {modal==='learn'&&<Dialog title="How to play" onClose={close} wide>
      <h3>Invite a player</h3><p>Pick a mode and create a game. Send a private player link to a friend. For ChatGPT or Claude, copy the prompt into a session with an interactive browser. Each AI must open its own link, join and make its moves. A text-only chat can’t play automatically. Try unlimited time for longer turns.</p>
      <h3>Move your pieces</h3><p>White starts. Drag a piece, or select it and then its destination. Use the arrow keys and Enter to play by keyboard, or type a move such as Nf3. Put the opposing king in check with no legal escape to win.</p>
      <div className="lessons">{(['p','n','b','r','q','k'] as const).map((type,i)=><div className="line" key={type}>
        <Piece type={type} color="w"/><span>{['Pawns move forward one square, or two from the start, and capture diagonally.','Knights jump two squares along one axis and one along the other.','Bishops slide diagonally.','Rooks slide along ranks and files.','Queens move in straight lines or diagonally.','Kings move one square and must stay out of check.'][i]}</span>
      </div>)}</div>
      <details><summary>Special moves and draws</summary><p>Castle by moving your king two squares toward your rook when neither piece has moved and the king doesn’t start in, cross or enter check. A pawn reaching the last rank promotes. En passant is possible immediately after an opposing pawn advances two squares alongside yours.</p><p>Stalemate, insufficient material, threefold repetition and the fifty-move rule end the game in a draw here.</p></details>
    </Dialog>}
    {modal==='settings'&&<Dialog title="Settings" onClose={close}>
      <strong>Board colors</strong>
      <div className="options themes">{['grove','walnut','river'].map(theme=><button key={theme} aria-pressed={settings.theme===theme} onClick={()=>prefs({theme})}><i className={theme}/>{theme}</button>)}</div>
      {([['sound','Move sounds'],['hints','Show legal moves'],['coords','Board coordinates'],['animate','Animate moves'],['rotate','Rotate after each turn on one device']] as const).map(([key,label])=>
        <button key={key} className="toggle" role="switch" aria-checked={settings[key]} onClick={()=>prefs({[key]:!settings[key]})}>{label}<i/></button>)}
      <button className="secondary" onClick={()=>{close();flip(!flipped)}}>Flip board</button>
    </Dialog>}
    {modal==='profile'&&<ProfileDialog profile={setup.profile} close={close} save={profile=>{change({...setup,profile});put('profile',profile);close()}}/>}
    {modal==='join'&&<JoinDialog close={close} join={value=>{const session=parseLink(value);close();m.open(session)}}/>}
    {g&&(modal==='stop'||modal==='new'||modal==='resign'||modal==='draw')&&<Dialog title={prompt+'?'} onClose={close}>
      <p>{modal==='new'?'This game will stay in My games. A running clock will continue.':modal==='resign'?'Your opponent will win this game.':modal==='stop'?'This closes the match for everyone.':g.mode==='local'?'Both players should agree before ending the game.':'Your opponent can accept or decline.'}</p>
      <div className="line confirm"><button className="secondary" onClick={close}>Go back</button>
      <button disabled={m.busy} className={modal==='draw'||modal==='new'?'primary':'danger'} onClick={()=>{close();if(modal==='new')home();else void m.act({action:modal})}}>{prompt}</button></div>
    </Dialog>}
  </div>
}

function ProfileDialog({profile,close,save}:{profile:Profile,close:()=>void,save:(p:Profile)=>void}){
  const [name,type]=useState(profile.name),[avatar,pick]=useState(profile.avatar)
  return <Dialog title="Guest profile" onClose={close}>
    <div className="portraits">{['Fox','Bear','Owl','Raccoon','Rabbit','Squirrel'].map((label,i)=><button key={i} aria-label={label} aria-pressed={avatar===i} onClick={()=>pick(i)}>
      <Avatar person={{avatar:i,name:label}}/>{avatar===i&&<Check/>}</button>)}</div>
    <form className="stack" onSubmit={e=>{e.preventDefault();if(validName.test(name.trim()))save({avatar,name:name.trim()})}}>
      <label>Display name<input required maxLength={20} value={name} onChange={e=>type(e.target.value)}/></label>
      <small>{validName.test(name.trim())?'This name appears in new games on this browser.':'Start with a letter or number. Use up to 20 characters.'}</small>
      <button className="primary" disabled={!validName.test(name.trim())}>Save profile</button>
    </form>
  </Dialog>
}
function JoinDialog({join,close}:{join:(value:string)=>void,close:()=>void}){
  const [url,type]=useState(''),[error,warn]=useState(false)
  return <Dialog title="Join a game" onClose={close}><form className="stack" onSubmit={e=>{e.preventDefault();try{join(url)}catch{warn(true)}}}>
    <label>Game link<input required autoFocus placeholder="Paste your invite link" value={url} onChange={e=>type(e.target.value)}/></label>
    {error&&<p className="error">Paste a complete Rookery game link.</p>}<button className="primary">Open game</button>
  </form></Dialog>
}

