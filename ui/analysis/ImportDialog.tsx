import { useRef, useState } from 'react'
import { ChartNoAxesCombined, ChevronRight, FileUp } from 'lucide-react'
import { Dialog } from '../common.tsx'
import { example, maxPgn, pgnError, studyPgn } from './study.ts'
import type { Study } from './study.ts'

export function ImportDialog({close,open,active,review}:{close:()=>void, open:(s:Study)=>void, active:boolean, review?:()=>void}) {
  const [pgn,type] = useState(''), [error,warn] = useState('')
  const file = useRef<HTMLInputElement>(null)
  return <Dialog title="Game analysis" onClose={close} className="analysis-dialog">
    {active ? <p>Analysis unlocks when the game ends. You’ll be able to check both players’ moves and try stronger lines.</p> :
      <>
        <p>Find blunders and brilliant moves with Stockfish. Your review runs in this browser.</p>
        {review && <button className="primary" onClick={review}><ChartNoAxesCombined/>Analyze this game</button>}
        <button className="sample-link" onClick={()=>open(studyPgn(example,true))}>
          <span className="sample-mark" aria-hidden="true">!!</span>
          <span className="grow"><strong>Try the example</strong><small>A queen sacrifice in seven moves</small></span><ChevronRight/>
        </button>
        <form className="stack" onSubmit={e=>{
          e.preventDefault()
          try {open(studyPgn(pgn))} catch {warn(pgnError)}
        }}>
          <div className="line"><label className="grow" htmlFor="analysis-import">Paste a game</label>
          <input ref={file} type="file" hidden accept=".pgn,.txt,application/x-chess-pgn,text/plain" onChange={async e=>{
            const input=e.currentTarget, entry=input.files?.[0]
            if(!entry)return
            input.value=''
            try {
              if (entry.size>maxPgn) throw Error()
              const text=await entry.text()
              type(text);warn(text.trim()?'':pgnError)
            } catch {warn(pgnError)}
          }}/>
          <button className="text-button" type="button" onClick={()=>file.current?.click()}><FileUp/>Open PGN</button></div>
          <textarea id="analysis-import" value={pgn} onChange={e=>{type(e.target.value);warn('')}} spellCheck={false} rows={4} placeholder="1. e4 e5 2. Nf3 Nc6 …"/>
          {error&&<p role="alert" className="error">{error}</p>}
          <button className={review?'secondary':'primary'} disabled={!pgn.trim()}><ChartNoAxesCombined/>Analyze PGN</button>
        </form>
      </>}
  </Dialog>
}
