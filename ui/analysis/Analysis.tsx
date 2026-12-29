import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, ArrowRight, Check, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, CircleHelp, Download, LoaderCircle, RefreshCw, X } from 'lucide-react'
import type { Color } from 'chess.js'
import { other, sideText } from '../../shared/model.ts'
import { ActionButton, Avatar, Dialog } from '../common.tsx'
import { Board } from '../Board.tsx'
import { Graph } from './Graph.tsx'
import { analyze } from './engine.ts'
import type { Report } from './engine.ts'
import { displayEval, glyph } from './grades.ts'
import { downloadReview } from './notation.ts'
import { lineMoves, moveName } from './study.ts'
import type { Study } from './study.ts'

const empty:Report = {positions:[], verdicts:[], done:false}
type Props = {
  study:Study, bottom:Color, flip:()=>void, close:()=>void, coords:boolean, animate:boolean
}

export function Analysis({study,bottom,flip,close,coords,animate}:Props) {
  const [report,setReport] = useState<Report>(empty)
  const [at,seek] = useState(0), [preview,setPreview] = useState(-1)
  const [response,setResponse] = useState(false)
  const [error,warn] = useState(false), [attempt,retry] = useState(0)
  const [info,explain] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  const {moves,players} = study
  const total = moves.length
  const {positions,verdicts,done} = report
  const move = moves[at-1], judgment = verdicts[at-1]
  const before = positions[at-1], after = positions[at]
  const canCompare = judgment && ['Blunder','Mistake','Inaccuracy'].includes(judgment.grade) && after?.pv.length>0
  const counter = canCompare && response
  const line = useMemo(()=>move && before ? (counter ? lineMoves(move.after,after.pv) : lineMoves(move.before,before.pv)) : [],[move,before,counter,after])
  const variation = line[preview]
  const last = variation ?? move
  const go = useCallback((n:number) => {
    touched.current=true
    seek(Math.max(0,Math.min(n,total)))
    setPreview(-1)
    setResponse(false)
  },[total])
  useEffect(()=>{
    const controller = new AbortController()
    setReport(empty)
    warn(false)
    analyze(study,controller.signal,r=>{
      if (controller.signal.aborted) return
      setReport(r)
      if (!touched.current && r.done) {
        const find = (name:string) => r.verdicts.findIndex(v=>v.grade===name)+1
        seek(find('Brilliant') || find('Blunder') || find('Mistake') || 1)
      }
    }).catch(()=>{if (!controller.signal.aborted) warn(true)})
    return ()=>controller.abort()
  },[study,attempt])
  useEffect(()=>{
    const key = (e:KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const keys:Record<string,number>={Home:0,End:total,ArrowLeft:at-1,ArrowRight:at+1}
      if(e.key in keys){e.preventDefault();go(keys[e.key])}
      if(e.key==='Escape'){if(preview>=0)setPreview(-1);else close()}
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[go,total,at,preview,close])
  useEffect(()=>{
    const box=list.current
    const selected=box?.querySelector<HTMLElement>('[aria-current]')
    if(box)box.scrollTop=selected?selected.offsetTop-(box.clientHeight-selected.offsetHeight)/2:0
  },[at])
  const nav = <div className="review-nav">
    <ActionButton label="First position" disabled={!at} onClick={()=>go(0)}><ChevronFirst/></ActionButton>
    <ActionButton label="Previous move" disabled={!at} onClick={()=>go(at-1)}><ChevronLeft/></ActionButton>
    <ActionButton label="Next move" disabled={at===total} onClick={()=>go(at+1)}><ChevronRight/></ActionButton>
    <ActionButton label="Last position" disabled={at===total} onClick={()=>go(total)}><ChevronLast/></ActionButton>
  </div>
  function player(side:Color) {
    const person=players[side]
    return <div className="player-bar">
      <div className="portrait"><Avatar person={person}/><span className={'stone '+side} title={sideText[side]}/></div>
      <div className="player-info grow"><div className="player-title">
        <strong>{person.name}</strong>{person.agent&&<span className="tag ai">AI</span>}
      </div></div>
      {bottom === side ? nav : <div className="line review-result">{study.result}<ActionButton label="Flip board" onClick={flip}><ArrowLeftRight/></ActionButton></div>}
    </div>
  }
  function highlight(grade:'Brilliant'|'Blunder') {
    const hits=verdicts.flatMap((v,i)=>v.grade===grade?[i+1]:[])
    return <button data-grade={grade} className="highlight" disabled={!hits.length}
      onClick={()=>go(hits.find(n=>n>at)??hits[0])}>
      <b aria-hidden="true">{glyph[grade]}</b>{grade==='Brilliant'?'Brilliant':'Blunders'}<strong>{hits.length}</strong>
    </button>
  }
  const offset = moves[0].color === 'b' ? 1 : 0
  const first = Number(moves[0].before.split(' ')[5])
  const shown = variation ? 'Best' : judgment?.grade
  return <main className="table review-table">
    <section className="play-area" aria-label="Analysis board">
      {player(other(bottom))}
      <Board fen={last?.after??moves[0].before} bottom={bottom} interactive={false} preview={false} last={last}
        onMove={()=>{}} onBlocked={()=>{}} hints={false} coords={coords} animate={animate}
        badge={shown && <span aria-hidden="true" className="move-badge" data-grade={shown}>{glyph[shown]}</span>}/>
      {player(bottom)}
    </section>
    <section className="panel review-panel" aria-label="Game analysis">
      <div className="review-heading">
        <h1 className="grow">Game analysis</h1>
        <ActionButton label="How analysis works" onClick={()=>explain(true)}><CircleHelp/></ActionButton>
        <ActionButton label="Download annotated PGN" disabled={!done} onClick={()=>downloadReview(study,report)}><Download/></ActionButton>
        <ActionButton label="Close analysis" onClick={close}><X/></ActionButton>
      </div>
      {error ? <div className="review-error" role="alert">
        <p>Stockfish couldn’t finish. Check your connection and try again.</p>
        <button className="text-button" onClick={()=>{setPreview(-1);setResponse(false);retry(attempt+1)}}><RefreshCw/>Retry</button>
      </div> : <div className="analysis-status">
        <span role="status">{done ? <><Check/>Analysis complete</> : <><LoaderCircle className="spin"/>Analyzing {verdicts.length} / {total}</>}</span>
        <span>{study.source==='demo'?'Example game':'Stockfish 19 Lite'}</span>
      </div>}
      <div className="highlights">{highlight('Brilliant')}{highlight('Blunder')}</div>
      <Graph moves={moves} report={report} at={at} go={go}/>
      <div className="verdict" data-grade={judgment?.grade} aria-live="polite">
        <div className="verdict-heading">
          {move ? <button className="played" title="Show played move" aria-pressed={!variation} onClick={()=>setPreview(-1)}>
            {moveName(move)}{judgment&&<b>{glyph[judgment.grade]}</b>}
          </button> : <strong>Starting position</strong>}
          {judgment && <strong>{judgment.grade}</strong>}
        </div>
        <p>{judgment?.reason ?? (error ? 'You can still replay the game.' :
          move ? 'Waiting for this move to be analyzed.' : done ? 'Choose a move in the list or step through with the arrow keys.' : 'Stockfish is checking the game on your device.')}</p>
        {judgment && before && after && <div className="eval-change">{displayEval(before)}<ArrowRight/>{displayEval(after)}
          {variation && <button onClick={()=>setPreview(-1)}>Back to game</button>}
        </div>}
      </div>
      <div className="best-line">
        <div className="line">
          {canCompare?<div className="response-toggle grow">
            <button aria-pressed={!counter} onClick={()=>{setResponse(false);setPreview(-1)}}>Best line</button>
            <button aria-pressed={counter} onClick={()=>{setResponse(true);setPreview(-1)}}>After {move.san}</button>
          </div>:<strong className="grow">{variation?'Previewing best line':'Best line'}</strong>}
          {before && <small>Depth {counter?after.depth:before.depth}</small>}</div>
        <div className="pv">
          {!move ? <small>Select a move to see the best line.</small> :
            !line.length ? <small>{error?'Analysis unavailable':'Calculating…'}</small> :
              line.map((m,i)=><button key={i} aria-label={'Preview '+moveName(m)} aria-pressed={preview===i}
                onClick={()=>setPreview(i===preview?-1:i)}>{m.san}</button>)}
        </div>
      </div>
      <div className="notation">
        <div className="moves" ref={list} aria-label="Analyzed moves">
          {Array.from({length:Math.ceil((total+offset)/2)},(_,i)=><div className="move-pair" key={i}>
            <span>{first+i}.</span>
            {[2*i-offset,2*i+1-offset].map(j=>{
              const m=moves[j], grade=verdicts[j]?.grade
              return m?<button key={j} onClick={()=>go(j+1)} aria-current={at===j+1?'step':undefined}
                aria-label={moveName(m)+(grade?', '+grade:'')} data-grade={grade}>
                {m.san}{grade && <b title={grade}>{glyph[grade]}</b>}
              </button>:<span key={j}>{j<0?'…':''}</span>
            })}
          </div>)}
        </div>
      </div>
    </section>
    {info&&<Dialog title="How analysis works" onClose={()=>explain(false)} wide>
      <p>Stockfish 19 Lite compares both players’ moves in your browser. Scores favor White when positive and Black when negative. One point is roughly a pawn. +M2 means White can force mate in two moves.</p>
      <p>Tap the graph, a highlighted move or the move list to jump to that position. Select a move in the best line to preview it. For errors, switch to the line after the played move to see how the opponent can respond. Use the left and right arrow keys to step through the game.</p>
      <h3>How moves are labeled</h3>
      <p><strong>Brilliant (!!)</strong> marks a sound top choice that offers material and stands out from the next option. <strong>Blunder (??)</strong> marks a major swing or a move that allows a forced mate from a playable position.</p>
      <p>Other labels include best (★), good (✓), forced (→), inaccuracy (?!) and mistake (?). These are Rookery estimates. Limited search depth and tactical complexity can affect the result.</p>
      <small><a href="./engine/README.txt" target="_blank" rel="noreferrer">Stockfish source and credits</a> · <a href="./engine/COPYING.txt" target="_blank" rel="noreferrer">GPL v3</a></small>
    </Dialog>}
  </main>
}
