import { useEffect, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { Clock3, Infinity as InfinityIcon } from 'lucide-react'
import { other, remaining, sideText, times } from '../shared/model.ts'
import type { Player, Ply, Time, View } from '../shared/model.ts'
import { Avatar } from './common.tsx'
import { Piece } from './Piece.tsx'

export const displayMs = (ms:number) => {
  const sec = Math.ceil(ms / 1000)
  return String(Math.floor(sec/60)).padStart(2,'0') + ':' + String(sec%60).padStart(2,'0')
}
const value: Record<PieceSymbol,number> = { p:1,n:3,b:3,r:5,q:9,k:0 }

function Captures({moves,side}: {moves:Ply[],side:Color}) {
  let score = 0
  const captured:PieceSymbol[] = []
  for (let i=0; i<moves.length; i++) {
    const {captured:type, promotion} = moves[i]
    const mine = side === (i % 2 ? 'b' : 'w')
    if (type) {
      score += value[type] * (mine ? 1 : -1)
      if (mine) captured.push(type)
    }
    if (promotion) score += (value[promotion]-1) * (mine ? 1 : -1)
  }
  if (score <= 0 && !captured.length) return null
  return <div className="captures" title={captured.length + ' captured'}>
    {captured.sort((a,b)=>value[a]-value[b]).map((type,i)=><Piece key={i} color={other(side)} type={type}/>)}
    {score>0 && <span>+{score}</span>}
  </div>
}

function PlayerClock({game,side,time,offset}: {game:View|null,side:Color,time:Time,offset:number}) {
  const [now, setNow] = useState(Date.now)
  const active = game?.phase === 'playing' && game.turn === side
  useEffect(() => {
    setNow(Date.now())
    if (active && time !== 'none') {
      const interval = setInterval(()=>setNow(Date.now()),200)
      return ()=>clearInterval(interval)
    }
  },[game,active,time])
  const ms = game ? remaining(game,side,now+offset) : times[time].minutes*60_000
  const untimed = time === 'none'
  const running = active && !untimed
  return <span className={'clock' + (active?' ticking':'') + (running && ms<20000?' urgent':'')}
    aria-label={sideText[side]+' clock '+(untimed?'Untimed':displayMs(ms))}>
    {untimed ? <InfinityIcon/> : <><Clock3/>{displayMs(ms)}</>}
  </span>
}

export function PlayerBar({person,side,game,me,time,moves,offset}: {
  person:Player, side:Color, game:View|null, me:boolean, time:Time, moves:Ply[], offset:number
}) {
  return <div className="player-bar">
    <div className="portrait"><Avatar person={person}/>
      <span className={'stone ' + side} title={sideText[side]}/>
    </div>
    <div className="player-info">
      <div className="player-title">
        <strong>{person.name}</strong>
        {person.agent ? <span className="tag ai">AI</span> : me && <span className="tag">You</span>}
        {me && person.agent && <span className="tag">You</span>}
      </div>
      <Captures side={side} moves={moves}/>
    </div>
    <PlayerClock side={side} game={game} time={time} offset={offset}/>
  </div>
}

