import "./analysis.test.ts"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { dispatch, handle } from '../server/api.ts'
import { command, createRoom, expire, Fault, identityFor, movePiece, position } from '../server/rules.ts'
import { defaultSetup, initialProfile, remaining, validId, validKey } from '../shared/model.ts'
import type { Command, Game, MoveInput, Promotion, Setup } from '../shared/model.ts'
import { database } from './adapter.ts'

const setup: Setup = { ...defaultSetup, profile: initialProfile }
const newLocal = async (over: Partial<Setup> = {}) => (await createRoom({ ...setup, mode: 'local', ...over }, 1_000)).room
function input(text: string): MoveInput {
  return { from: text.slice(0,2) as Square, to: text.slice(2,4) as Square, promotion: text[4] as Promotion }
}
function play(g: Game, moves: string) {
  for (const str of moves.split(' ')) movePiece(g, input(str), g.started + 100)
}

test('ChatGPT and Claude have independent seats. A watch link and the host cannot play', async () => {
  const db = database()
  const game = await dispatch({ type:'create', setup:{ ...setup, mode:'bots', side:'b' } }, db, 'host', 1000)
  assert.ok('access' in game && game.access)
  const { view: v, access } = game
  const { w, b } = access.invites!
  assert.ok(w && b && validKey.test(w) && validKey.test(b) && w !== b)
  assert.ok(validId.test(v.id))
  assert.equal(v.role, 'host')
  assert.equal(v.players.w.agent, 'Claude')
  assert.equal(v.players.b.agent, 'ChatGPT')
  const act = (key: string, version: number, command: Command) =>
    dispatch({ type: 'act', id:v.id, key, version, command }, db, 'other', 2000 + version * 100)
  const join: Command = { action: 'join', profile: initialProfile }
  await assert.rejects(act('', 1, join), /Spectators/)
  await assert.rejects(act('a'.repeat(48), 1, join), /invalid/)
  const black = await act(b, 1, join)
  assert.ok('view' in black && black.view.joined.b && black.view.phase === 'waiting')
  assert.equal(black.view.players.b.name, 'ChatGPT')
  await assert.rejects(act(w, 1, join), /changed/)
  const white = await act(w, 2, join)
  assert.ok('view' in white && white.view.joined.w && white.view.phase === 'playing')
  assert.equal(white.view.started, 2200)
  const move: Command = { action:'move', from:'e2', to:'e4' }
  for (const key of [b, '', access.key]) await assert.rejects(act(key, 3, move), Fault)
  await assert.rejects(act(w, 3, { ...move, to: 'e5' }), /legal/)
  const requests = await Promise.allSettled([act(w, 3, move), act(w, 3, { ...move, to:'e3' })])
  assert.equal(requests.filter(r=>r.status === 'fulfilled').length, 1)
  const spectate = await dispatch({type:'read', id:v.id, key:''}, db, 'anyone', 2500)
  assert.ok('view' in spectate && spectate.view.role === 'watch' && spectate.view.moves.length === 1)
  const data = JSON.stringify(spectate)
  for (const key of [w, b, access.key]) {
    assert.ok(!data.includes(key))
    assert.ok(!data.includes(await identityFor(key)))
  }
  assert.deepEqual(await dispatch({type:'read', id:v.id, key:w, version:4}, db, 'anyone', 2500),
    { unchanged:true, now:2500 })
  await act(access.key, 4, {action:'pause'})
  await assert.rejects(act(b, 5, {action:'move', from:'e7', to:'e5'}))
  await act(access.key, 5, {action:'resume'})
  const response = await act(b, 6, {action:'move', from:'e7', to:'e5'})
  assert.ok('view' in response && response.view.moves.length === 2)
})
test('human can host as Black, agent plays White and neither can control the other', async () => {
  const {room:r,access:a} = await createRoom({...setup,side:'b',agent:'Claude'}, 1000)
  assert.equal(r.game.players.b.name, 'Guest')
  assert.equal(r.game.players.w.name, 'Claude')
  assert.equal(a.invites?.b, undefined)
  const white = await identityFor(a.invites!.w!)
  command(r,white,{action:'join',profile:initialProfile},2000)
  command(r,white,{action:'move', ...input('g1f3')},3000)
  assert.throws(()=>command(r,white,{action:'move',...input('g8f6')},4000))
  command(r,r.owner,{action:'move',...input('g8f6')},4000)
  assert.equal(r.game.turn,'w')
  command(r,white,{action:'resign'},5000)
  assert.equal(r.game.ending?.winner,'b')
  command(r,r.owner,{action:'rematch'},5100)
  assert.throws(()=>command(r,r.owner,{action:'rematch'},5200))
  command(r,white,{action:'rematch'},5300)
  assert.equal(r.game.round,2)
  assert.equal(r.game.players.w.name,'Guest')
  assert.equal(r.seats.b,white)
  assert.equal(r.game.moves.length,0)
})
test('human guests join once and can decline or accept a draw', async () => {
  const {room,access} = await createRoom({...setup,mode:'online'},100)
  const friend = await identityFor(access.invites!.b!)
  const join: Command = {action:'join',profile:{name:'Sam',avatar:5}}
  command(room,friend,join,200)
  assert.equal(room.game.players.b.name,'Sam')
  assert.throws(()=>command(room,friend,join,300))
  command(room,room.owner,{action:'draw'},400)
  command(room,friend,{action:'decline'},500)
  command(room,friend,{action:'draw'},600)
  command(room,room.owner,{action:'draw'},700)
  assert.deepEqual(room.game.ending,{winner:null,reason:'agreement'})
})
test('clock increments, pause, resume, undo and timeout', async () => {
  const r = await newLocal({time:'3+2'})
  const g = r.game
  command(r,r.owner,{action:'move',...input('e2e4')},6000)
  assert.equal(g.clocks.w, 177_000)
  command(r,r.owner,{action:'pause'},7000)
  assert.equal(remaining(g,'b',460000),179_000)
  command(r,r.owner,{action:'resume'},460000)
  assert.equal(remaining(g,'b',461000),178_000)
  command(r,r.owner,{action:'undo'},462000)
  assert.equal(g.turn,'w')
  assert.equal(remaining(g,'w',462000),180_000)
  assert.equal(expire(g,642000),true)
  assert.deepEqual(g.ending,{reason:'timeout',winner:'b'})
  assert.equal(expire(g,650000),false)
})
test('expired positions resolve on next poll even with unchanged version', async () => {
  const db = database()
  const r = await dispatch({type:'create', setup:{...setup,mode:'local',time:'1'}},db,'local',0)
  assert.ok('view' in r)
  const read = await dispatch({type:'read',id:r.view.id,key:'',version:1},db,'local',61000)
  assert.ok('view' in read && read.view.ending?.reason === 'timeout')
})
test('castling, en passant and promotion are legal and recorded', async () => {
  const {game:g} = await newLocal()
  play(g, 'e2e4 a7a6 e4e5 d7d5 e5d6')
  assert.equal(new Chess(position(g)).get('d5'),undefined)
  assert.equal(g.moves.at(-1)?.captured,'p')
  const {game:h} = await newLocal()
  play(h,'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1')
  assert.equal(h.moves.at(-1)?.san,'O-O')
  assert.equal(new Chess(position(h)).get('f1')?.type,'r')
  const {game:j} = await newLocal()
  play(j,'a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2')
  assert.throws(()=>play(j,'b7a8'),Fault)
  play(j,'b7a8n')
  assert.equal(new Chess(position(j)).get('a8')?.type,'n')
})
test('mate ends the game and disallows further moves', async () => {
  const {game} = await newLocal()
  play(game,'f2f3 e7e5 g2g4 d8h4')
  assert.deepEqual(game.ending, {reason:'mate',winner:'b'})
  assert.equal(game.moves.at(-1)?.san,'Qh4#')
  assert.throws(()=>play(game,'e2e3'),Fault)
})
test('untimed matches can last days and automatic threefold includes opening position', async () => {
  const {game} = await newLocal({time:'none'})
  assert.equal(expire(game,3_000_000_000),false)
  play(game,'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')
  assert.deepEqual(game.ending,{reason:'repetition',winner:null})
})
test('invalid setup and malformed API requests are rejected before any play', async () => {
  const db = database()
  const send = (body:string,origin='https://kanishk-dadhich.github.io') =>
    handle(new Request('https://example.org/api/chess',{method:'POST',headers:{origin},body}),db)
  assert.equal((await send('{')).status,400)
  assert.equal((await send('[]')).status,400)
  assert.equal((await send('a'.repeat(5000))).status,413)
  assert.equal((await send('{}','https://other.example')).status,403)
  for (const bad of [{mode:'chess'}, {profile:{name:'<script>',avatar:2}}, {side:'red'}, {agent:'other'}])
    assert.equal((await send(JSON.stringify({type:'create',setup:{...setup,...bad}}))).status,400)
  const good = await send(JSON.stringify({type:'create',setup}))
  assert.equal(good.status,200)
  assert.equal(good.headers.get('access-control-allow-origin'),'https://kanishk-dadhich.github.io')
  assert.match(good.headers.get('cache-control')!,/no-store/)
})

