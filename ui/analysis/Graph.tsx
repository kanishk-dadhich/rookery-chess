import { useState } from 'react'
import type { Move } from 'chess.js'
import { balance, displayEval } from './grades.ts'
import type { Report } from './engine.ts'
import { moveName } from './study.ts'

type GraphProps = { moves:Move[], report:Report, at:number, go:(n:number)=>void }

export function Graph({moves,report,at,go}:GraphProps) {
  const [hover,point] = useState<number>()
  const {positions,verdicts} = report
  const total = moves.length
  const x = (i:number) => i / total * 100
  const y = (i:number) => 50 - 41 * balance(positions[i].cp)
  const label = (n:number) => (n ? moveName(moves[n-1]) : 'Start') + ' · '+ (positions[n]?displayEval(positions[n]):'Pending')
  const line = positions.map((_,i)=>x(i)+','+y(i)).join(' ')
  const current = hover ?? at
  const locate = (e:React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(total,Math.round((e.clientX-rect.left) / rect.width * total)))
  }
  return <div className="evaluation">
    <div className="line"><span className="grow">White’s evaluation</span><strong>{label(current)}</strong></div>
    <div className="eval-chart" role="slider" tabIndex={0} aria-label="Game evaluation" aria-valuemin={0} aria-valuemax={total}
      aria-valuenow={at} aria-valuetext={label(at)}
      onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);go(locate(e))}}}
      onPointerMove={e=>{const n=locate(e);point(n);if(e.currentTarget.hasPointerCapture(e.pointerId))go(n)}}
      onPointerLeave={()=>point(undefined)} onPointerUp={()=>point(undefined)} onPointerCancel={()=>point(undefined)}
      onKeyDown={e=>{
        const keys:Record<string,number>={Home:0,End:total,ArrowUp:at+1,ArrowDown:at-1,ArrowLeft:at-1,ArrowRight:at+1}
        if(e.key in keys){e.preventDefault();e.stopPropagation();point(undefined);go(keys[e.key])}
      }}>
      {positions.length>0&&<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon fill="#354d44" points={'0,0 '+line+' '+x(positions.length-1)+',0'}/>
        <path d="M0 50H100" stroke="#a0ad9f" strokeWidth="1.3" strokeDasharray="4 3" vectorEffect="non-scaling-stroke"/>
        <polyline points={line} stroke="#69917b" strokeWidth="1.7" fill="none" vectorEffect="non-scaling-stroke"/>
      </svg>}
      {verdicts.map(({grade},i)=>grade==='Brilliant'||grade==='Blunder' ?
        <i key={i} data-grade={grade} style={{left:x(i+1)+'%',top:y(i+1)+'%'}}/>:null)}
      <span className="eval-pointer" style={{left:'clamp(0px,'+x(current)+'%,100% - 2px)'}}/>
    </div>
  </div>
}
