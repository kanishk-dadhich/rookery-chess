import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { Chess, SQUARES } from 'chess.js'
import type { Color, Square } from 'chess.js'
import { pieceNames, sideText } from '../shared/model.ts'
import type { MoveInput, Ply } from '../shared/model.ts'
import { Piece } from './Piece.tsx'
import { Dialog } from './common.tsx'

type BoardProps = {
  fen: string
  bottom: Color
  interactive: boolean
  preview: boolean
  last?: Pick<Ply,'from'|'to'|'after'>
  badge?: ReactNode
  onMove: (move: MoveInput) => void
  onBlocked: () => void
  hints: boolean
  coords: boolean
  animate: boolean
}
type Drag = { from: Square, x: number, y: number, size:number, target?:Square }
type Pointer = { id: number, from: Square, x: number, y: number, moved: boolean }
type Choice = { from: Square, to: Square }

export function Board({fen,bottom,interactive,preview,last,badge,onMove,onBlocked,hints,coords,animate}: BoardProps) {
  const boardRef = useRef<HTMLDivElement>(null)
  const board = useMemo(() => new Chess(fen), [fen])
  const cells = useMemo(() => bottom === 'w' ? SQUARES : SQUARES.slice().reverse(), [bottom])
  const [selected, select] = useState<Square>()
  const [cursor, setCursor] = useState<Square>('e2')
  const [promotion, promote] = useState<Choice | null>(null)
  const [drag, setDrag] = useState<Drag>()
  const pointer = useRef<Pointer | null>(null)
  const skipClick = useRef(false)
  const skipMotion = useRef<Square | null>(null)
  const turn = board.turn()
  const moves = useMemo(() => selected ? board.moves({ square: selected, verbose: true }) : [], [board,selected])
  const inCheck = board.isCheck()
  const prev = useRef(fen)
  useLayoutEffect(() => {
    select(undefined)
    promote(null)
    setDrag(undefined)
    pointer.current = null
    if (animate && last && prev.current !== fen && last.after === fen && skipMotion.current !== last.to) {
      const element = boardRef.current?.querySelector('[data-square="' + last.to + '"] .piece')
      const i = cells.indexOf(last.from)
      const j = cells.indexOf(last.to)
      const dx = (i % 8 - j % 8) * 100
      const dy = (Math.floor(i/8) - Math.floor(j/8)) * 100
      element?.animate?.([{transform:'translate(' + dx + '%, ' + dy + '%)'},{ transform:'none' }],
        { duration: 185, easing: 'cubic-bezier(.15,.7,.3,1)' })
    }
    skipMotion.current = null
    prev.current = fen
  }, [fen, cells, animate, last?.after, interactive])
  useEffect(() => {
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') { select(undefined); setDrag(undefined); pointer.current = null }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])

  function move(from: Square, to: Square) {
    const valid = board.moves({square:from,verbose:true}).find(m => m.to === to)
    if (!valid) { select(undefined); return }
    if (valid.promotion) promote({ from, to })
    else onMove({ from, to })
    select(undefined)
  }
  function pick(square: Square) {
    if (!interactive) { onBlocked(); return }
    const own = board.get(square)?.color === turn
    if (selected === square) select(undefined)
    else if (own) select(square)
    else if (selected) move(selected,square)
  }
  function press(e: PointerEvent<HTMLButtonElement>, from: Square) {
    skipClick.current = false
    if (!interactive || e.button !== 0 || !e.isPrimary || board.get(from)?.color !== turn) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointer.current = { id:e.pointerId,from,x:e.clientX,y:e.clientY,moved:false }
  }
  function locate(clientX: number, clientY: number) {
    const {left,top,width} = boardRef.current!.getBoundingClientRect()
    const size = width / 8, x = clientX - left, y = clientY - top
    const target = x >= 0 && y >= 0 && x < width && y < width ? cells[Math.floor(y/size)*8 + Math.floor(x/size)] : undefined
    return { size,x,y,target }
  }
  function glide(e: PointerEvent) {
    const p = pointer.current
    if (!p || p.id !== e.pointerId) return
    if (!p.moved && Math.hypot(e.clientX - p.x,e.clientY - p.y) < 5) return
    p.moved = true
    select(p.from)
    setDrag({ from:p.from, ...locate(e.clientX, e.clientY) })
  }
  function drop(e: PointerEvent) {
    const p = pointer.current
    if (!p || p.id !== e.pointerId) return
    pointer.current = null
    setDrag(undefined)
    if (!p.moved) return
    skipClick.current = true
    const {target} = locate(e.clientX,e.clientY)
    if (target && target !== p.from) {
      skipMotion.current = target
      move(p.from,target)
    } else select(undefined)
  }
  function keyboard(e: KeyboardEvent, i:number) {
    const shifts: Record<string,number> = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-8, ArrowDown:8 }
    if (!(e.key in shifts)) return
    e.preventDefault()
    const j = i + shifts[e.key]
    if (!cells[j] || Math.abs(i%8 - j%8) > 1) return
    setCursor(cells[j])
    boardRef.current?.querySelector<HTMLButtonElement>('[data-square="' + cells[j] + '"]')?.focus()
  }
  return <>
    <div className={'board-shell' + (preview ? ' preview' : '')}>
      <div ref={boardRef} className={'board' + (interactive ? ' playable' : '')} role="group"
        aria-label={'Chessboard, ' + sideText[turn] + (interactive ? ' to move. Arrow keys navigate, Enter selects, Escape clears.' : ' to move. Read only.')}
        onPointerMove={glide} onPointerUp={drop} onPointerCancel={() => { pointer.current=null; setDrag(undefined); select(undefined) }}
        onDragStart={e => e.preventDefault()} onContextMenu={e => e.preventDefault()}>
        {cells.map((square,i) => {
          const piece = board.get(square)
          const light = (i % 8 + Math.floor(i / 8)) % 2 === 0
          const active = selected === square
          const marked = last?.from === square || last?.to === square
          const legal = moves.find(move => move.to === square)
          const danger = inCheck && piece?.type === 'k' && piece.color === turn
          const own = piece?.color === turn
          return <button key={square} type="button" data-square={square}
            className={['sq',light?'light':'dark',active?'selected':'',marked?'last':'',danger?'check':'',
              own?'own':'',legal?'legal':'',drag?.target===square?'hovered':'',last?.to===square?'destination':''].join(' ')}
            aria-label={square + (piece ? ', ' + sideText[piece.color] + ' ' + pieceNames[piece.type].toLowerCase() : ', empty')
              + (legal ? ', legal move ' + legal.san : '') + (danger?', check':'')}
            aria-pressed={active} tabIndex={cursor===square?0:-1}
            onFocus={() => setCursor(square)} onPointerDown={e=>press(e,square)}
            onKeyDown={e=>keyboard(e,i)} onClick={e => {
              if (skipClick.current && e.detail !== 0) { skipClick.current = false; return }
              pick(square)
            }}>
            {coords && i % 8 === 0 && <span className="rank">{square[1]}</span>}
            {coords && i >= 56 && <span className="file">{square[0]}</span>}
            {piece && <Piece type={piece.type} color={piece.color} className={drag?.from===square?'lifted':''}/>}
            {last?.to === square && badge}
            {hints && legal && <span className={legal.captured ? 'take-marker' : 'move-marker'}/>}
          </button>
        })}
        {drag && board.get(drag.from) && <div className="drag-piece"
          style={{ width:drag.size,height:drag.size,left:drag.x,top:drag.y }}>
          <Piece type={board.get(drag.from)!.type} color={turn}/>
        </div>}
      </div>
    </div>
    {promotion && <Dialog title="Promote pawn" onClose={() => promote(null)}>
      <div className="promotion options">{(['q','r','b','n'] as const).map(type =>
        <button key={type} onClick={() => { onMove({ ...promotion,promotion:type }); promote(null) }}>
          <Piece color={turn} type={type}/>{pieceNames[type]}
        </button>)}</div>
    </Dialog>}
  </>
}

