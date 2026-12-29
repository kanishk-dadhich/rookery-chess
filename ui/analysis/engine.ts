import type { Color } from 'chess.js'
import { DEFAULT_POSITION } from 'chess.js'
import { gradeMove } from './grades.ts'
import type { Evaluation, Verdict } from './grades.ts'
import type { Study } from './study.ts'

export type Report = { positions: Evaluation[], verdicts: Verdict[], done:boolean }
const cache = new Map<string,Report>()

export function parseInfo(line: string, turn: Color) {
  if (/\b(?:upperbound|lowerbound)\b/.test(line)) return
  const hit = /^info depth (\d+).*?\bmultipv ([12]) score (cp|mate) (-?\d+).*?\bpv (.+)$/.exec(line)
  if (!hit) return
  const [,depth,rank,kind,value,moves] = hit
  const pv = moves.trim().split(/\s+/).slice(0,8)
  if (!pv.every(token => /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(token))) return
  const score = Number(value) * (turn === 'w' ? 1 : -1)
  const exact = kind === 'mate' ? {cp:Math.sign(score) * 10000, mate:Math.abs(score)} : {cp:score}
  return { rank:Number(rank), evaluation:{...exact, depth:Number(depth), pv} }
}

// MultiPV can end halfway through an iteration when a node limit is reached.
// Use the deepest pair for the actual best move, never a bound or stale rival.
export function selectLines(lines: string[], turn: Color) {
  const best = lines.at(-1)?.split(' ')[1]
  const depths = new Map<number, (Evaluation | undefined)[]>()
  for (const line of lines) {
    const entry = parseInfo(line,turn)
    if (!entry) continue
    const {evaluation,rank} = entry
    const pair = depths.get(evaluation.depth) ?? []
    pair[rank-1] = evaluation
    depths.set(evaluation.depth,pair)
  }
  const pairs = [...depths.values()].reverse().filter(([first]) => first && first.pv[0] === best)
  const [first,second] = pairs.find(([a,b]) => b && b.pv[0] !== a?.pv[0]) ?? pairs[0] ?? []
  if (!first) throw Error('Incomplete engine response')
  return {...first, second:second ? {cp:second.cp, mate:second.mate} : undefined}
}

function engine(signal: AbortSignal) {
  const worker = new Worker(new URL('./engine/stockfish-19-lite-single.js',document.baseURI))
  let fail: ((e:Error) => void) | undefined
  const stop = () => {
    worker.terminate()
    fail?.(new Error('Analysis stopped'))
  }
  signal.addEventListener('abort',stop,{once:true})
  worker.onerror = e => {e.preventDefault(); fail?.(new Error('Unable to run Stockfish'))}
  worker.onmessageerror = () => fail?.(new Error('Engine communication failed'))
  const send = (commands:string[], until:string) => new Promise<string[]>((resolve,reject)=>{
    if (signal.aborted) {reject(new Error('Analysis stopped'));return}
    const lines:string[] = []
    const timer = setTimeout(()=>fail?.(new Error('Engine timeout')),30000)
    fail = e => {clearTimeout(timer);fail=undefined;reject(e)}
    worker.onmessage = ({data}) => {
      if (typeof data !== 'string') return
      for (const raw of data.split('\n')) {
        const line = raw.trim()
        if (line.startsWith('info depth ')) lines.push(line)
        if (line.startsWith(until)) {
          clearTimeout(timer)
          fail=undefined
          worker.onmessage=null
          resolve([...lines,line])
          return
        }
      }
    }
    for (const command of commands) worker.postMessage(command)
  })
  return {
    async start() {
      await send(['uci'],'uciok')
      await send(['setoption name MultiPV value 2','setoption name Hash value 16','ucinewgame','isready'],'readyok')
    },
    async evaluate(position:string, side:Color, deep:boolean) {
      const search = deep ? 'go depth 16 nodes 140000' : 'go depth 13 nodes 30000'
      return selectLines(await send([position,search],'bestmove '),side)
    },
    close() {signal.removeEventListener('abort',stop); stop()}
  }
}

export async function analyze(study: Study, signal: AbortSignal, progress: (report:Report) => void) {
  const {moves,final} = study
  const start = moves[0].before
  const history = moves.map(m => m.lan)
  const key = start+' '+history.join(' ')
  const cached = cache.get(key)
  if (cached) {progress(cached);return}
  const positions:Evaluation[] = [], verdicts:Verdict[] = []
  const refined = new Set<number>()
  const fish = engine(signal)
  async function evaluate(index:number, deep = false):Promise<Evaluation> {
    if (index === moves.length && final) {
      return final === 'draw' ? {cp:0, terminal:'draw', pv:[], depth:0} :
        {cp:moves[index-1].color === 'w' ? 10000 : -10000, mate:0, terminal:'mate', pv:[], depth:0}
    }
    const side = index < moves.length ? moves[index].color : moves[index-1].color === 'w' ? 'b' : 'w'
    const position = 'position ' + (start === DEFAULT_POSITION ? 'startpos' : 'fen '+start) +
      (index ? ' moves '+history.slice(0,index).join(' ') : '')
    return fish.evaluate(position,side,deep)
  }
  const classify = (i:number) => gradeMove(moves[i],positions[i],positions[i+1],moves[i+1],positions[i+2])
  try {
    await fish.start()
    positions[0] = await evaluate(0)
    progress({positions:positions.slice(),verdicts:[],done:false})
    for (let i=0; i<moves.length; i++) {
      positions[i+1] = await evaluate(i+1)
      const first = classify(i)
      // Spend extra work on likely turning points, including the position
      // immediately before the move. Keep adjacent evaluations consistent.
      if (first.grade === 'Brilliant' || first.grade === 'Blunder') {
        for (const n of [i,i+1]) {
          if (refined.has(n) || positions[n].terminal) continue
          positions[n] = await evaluate(n,true)
          refined.add(n)
        }
        if (i>1 && verdicts[i-2].grade==='Brilliant') verdicts[i-2] = classify(i-2)
        if (i>0) verdicts[i-1] = classify(i-1)
      } else if (i>0 && verdicts[i-1].grade==='Brilliant') verdicts[i-1] = classify(i-1)
      verdicts[i] = classify(i)
      const done = i+1 === moves.length
      const report = {positions:positions.slice(),verdicts:verdicts.slice(),done}
      if (done) {
        if (cache.size >= 8) cache.delete(cache.keys().next().value!)
        cache.set(key,report)
      }
      progress(report)
    }
  } finally {fish.close()}
}
