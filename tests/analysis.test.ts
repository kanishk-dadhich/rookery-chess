import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { example, lineMoves, moveName, studyMatch, studyPgn } from '../ui/analysis/study.ts'
import { parseInfo, selectLines } from '../ui/analysis/engine.ts'
import { displayEval, gradeMove, sacrifice } from '../ui/analysis/grades.ts'
import type { Evaluation } from '../ui/analysis/grades.ts'
import { annotatedPgn } from '../ui/analysis/notation.ts'
import { createRoom, movePiece, publicView } from '../server/rules.ts'
import { defaultSetup, initialProfile } from '../shared/model.ts'

const cp=(cp:number,pv:string='',second?:number):Evaluation => ({
  cp, depth:12, pv:pv?pv.split(' '):[], second:second !== undefined?{cp:second}:undefined
})
const mate=(distance:number,pv:string):Evaluation=>({...cp(Math.sign(distance)*10000,pv),mate:Math.abs(distance)})

test('White-relative UCI evaluation handles Black, mate, bounds and unfinished MultiPV iterations',()=>{
  assert.equal(parseInfo('info depth 13 multipv 1 score cp -90 nodes 10000 pv b8c6','b')?.evaluation.cp,90)
  assert.equal(parseInfo('info depth 11 multipv 1 score cp 99 upperbound nodes 2000 pv b8c6','w'),undefined)
  assert.equal(parseInfo('info depth 14 multipv 1 score mate -2 pv b8c6','b')?.evaluation.mate,2)
  const lines=[
    'info depth 10 seldepth 15 multipv 1 score cp -32 nodes 50 pv e7e5 g1f3',
    'info depth 10 seldepth 15 multipv 2 score cp -50 nodes 50 pv c7c5 g1f3',
    'info depth 11 seldepth 16 multipv 1 score cp -41 nodes 90 pv e7e5 g1f3',
    'bestmove e7e5 ponder g1f3'
  ]
  const result=selectLines(lines,'b')
  assert.equal(result.depth,10)
  assert.equal(result.cp,32)
  assert.equal(result.second?.cp,50)
  assert.equal(displayEval(mate(-2,'b8c6')),'−M2')
  assert.throws(()=>selectLines(['bestmove (none)'],'w'))
})

test('White and Black are penalized in the correct direction, with saturation in decided positions',()=>{
  const [w,b]=studyPgn('1. e4 e5').moves
  assert.equal(gradeMove(w,cp(10,'d2d4'),cp(-250)).grade,'Blunder')
  assert.equal(gradeMove(b,cp(10,'c7c5'),cp(250)).grade,'Blunder')
  assert.equal(gradeMove(b,cp(10,'c7c5'),cp(-250)).grade,'Good')
  assert.equal(gradeMove(w,cp(1100,'d2d4'),cp(850)).grade,'Good')
  assert.equal(gradeMove(w,cp(20,'d2d4'),cp(-100)).grade,'Mistake')
  assert.equal(gradeMove(w,cp(20,'d2d4'),cp(-40)).grade,'Inaccuracy')
  assert.equal(gradeMove(w,cp(20,'e2e4',-80),cp(25)).grade,'Best')
})

test('a sound, unusual queen offer can be brilliant, an obvious trade or a losing offer cannot',()=>{
  const {moves:m}=studyPgn(example)
  const before=cp(232,'f3e5',94), after=cp(230,'d6e5')
  assert.deepEqual(sacrifice(m[8]),{piece:'queen',square:'d1',take:'Bxd1'})
  const brilliant=gradeMove(m[8],before,after,m[9],mate(2,'c4f7'))
  assert.equal(brilliant.grade,'Brilliant')
  assert.match(brilliant.reason,/Bxd1.*mate in 2/)
  assert.equal(gradeMove(m[8],before,cp(-230)).grade,'Best') // chosen PV stays exempt from noisy blunder labels
  assert.notEqual(gradeMove(m[8],cp(232,'f3e5',215),after).grade,'Brilliant')
  assert.equal(gradeMove(m[9],after,mate(2,'c4f7')).grade,'Blunder')
  assert.equal(gradeMove(m[11],mate(1,'e8e7'),mate(1,'c3d5')).grade,'Forced')
  assert.equal(gradeMove(m[12],mate(1,'c3d5'),{...cp(10000),mate:0,terminal:'mate'}).grade,'Best')
  const trade=studyPgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6').moves.at(-1)!
  assert.equal(sacrifice(trade),undefined)
})

test('Fool’s mate has an unambiguous blunder and a terminal mate',()=>{
  const study=studyPgn('1. f3 e5 2. g4 Qh4#')
  assert.equal(study.final,'mate')
  const verdict=gradeMove(study.moves[2],cp(-61,'b1c3'),mate(-1,'d8h4'))
  assert.equal(verdict.grade,'Blunder')
  assert.match(verdict.reason,/Black.*Qh4#/)
})

test('PGN imports validate moves, recognize repetition and keep custom starts with Black to play',()=>{
  assert.throws(()=>studyPgn('1. e4 e6 2. Qxe8#'))
  assert.throws(()=>studyPgn('[Event "Empty"]\n\n*'))
  assert.throws(()=>studyPgn(' '.repeat(66000)+'1. e4'))
  assert.equal(studyPgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8').final,'draw')
  const study=studyPgn('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/1p6/7K b - - 0 24"]\n\n24... b1=Q+')
  assert.equal(moveName(study.moves[0]),'24… b1=Q+')
  assert.equal(lineMoves(study.moves[0].before,['b2b1n'])[0].san,'b1=N')
  assert.equal(studyPgn('1. e4 {A note} e5 (1... d5) 2. Nf3').moves.length,3)
})

test('the live game object is preserved and review rejects unfinished games',async()=>{
  const {room}=await createRoom({...defaultSetup,mode:'local',profile:initialProfile},1000)
  const view=()=>publicView(room,room.owner,1200)
  movePiece(room.game,{from:'e2',to:'e4'},1050)
  assert.throws(()=>studyMatch(view()),/Finish/)
  room.game.ending={winner:'w',reason:'resign'}
  room.game.phase='ended'
  const g=view(), stored=JSON.stringify(g)
  const review=studyMatch(g)
  assert.equal(review.moves[0].san,'e4')
  assert.equal(review.final,null)
  assert.equal(review.result,'White wins')
  assert.equal(JSON.stringify(g),stored)
})

test('annotated PGN includes alternatives, scores, player names and is legal on reimport',()=>{
  const study=studyPgn('[White "Jade"]\n[Black "Rose"]\n\n1. f3 e5 2. g4 Qh4# 0-1')
  const positions=[cp(35,'e2e4'),cp(-65,'e7e5'),cp(-61,'b1c3'),mate(-1,'d8h4'),{...cp(-10000),mate:0,terminal:'mate' as const}]
  const verdicts=study.moves.map((m,i)=>gradeMove(m,positions[i],positions[i+1]))
  const text=annotatedPgn(study,{positions,verdicts,done:true})
  assert.match(text,/Blunder/)
  assert.match(text,/Best line Nc3/)
  assert.match(text,/\[%eval #-1\]/)
  assert.match(text,/\[White "Jade"\]/)
  const imported=new Chess()
  imported.loadPgn(text)
  assert.ok(imported.isCheckmate())
  assert.deepEqual(imported.history(),study.moves.map(m=>m.san))
})
