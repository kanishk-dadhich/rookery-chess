import type { Game, Reply, RequestBody } from '../shared/model.ts'
import { validId, validKey } from '../shared/model.ts'
import { command, createRoom, expire, Fault, identityFor, publicView, roleOf } from './rules.ts'
import type { Room } from './rules.ts'

// Small interface shared by Cloudflare D1 and the local SQLite test adapter.
export type Database = {
  prepare(sql: string): {
    bind(...values: (string | number | null)[]): {
      first<T>(): Promise<T | null>
      run(): Promise<{ meta: { changes: number } }>
    }
  }
}

const GITHUB_ORIGIN = 'https://kanishk-dadhich.github.io'
const retention = 30 * 24 * 60 * 60 * 1000
const deadline = (g: Game) => g.time !== 'none' && g.phase === 'playing' ? g.started + g.clocks[g.turn] : null

export async function limitCreation(db: Database, address: string, now: number) {
  const window = Math.floor(now / 600_000)
  const bucket = await identityFor(window + '-' + address)
  const entry = await db.prepare(`INSERT INTO limits(bucket,until,count) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count`)
    .bind(bucket, (window + 1) * 600_000).first<{ count: number }>()
  if (!entry || entry.count > 50) throw new Fault('Too many new games. Try again in a few minutes.', 429)
  if (entry.count === 1) {
    await db.prepare('DELETE FROM limits WHERE bucket IN (SELECT bucket FROM limits WHERE until < ? LIMIT 100)').bind(now).run()
    await db.prepare('DELETE FROM games WHERE id IN (SELECT id FROM games WHERE updated < ? LIMIT 100)').bind(now - retention).run()
  }
}

async function save(db: Database, room: Room, previous: number) {
  const g = room.game
  const row = await db.prepare('UPDATE games SET state=?,version=?,deadline=?,updated=? WHERE id=? AND version=?')
    .bind(JSON.stringify(room), g.version, deadline(g), g.updated, g.id, previous).run()
  if (!row.meta.changes) throw new Fault('The game just changed. Refreshing the board.', 409)
}

export async function dispatch(body: RequestBody, db: Database, address: string, now: number): Promise<Reply> {
  if (!body || typeof body !== 'object') throw new Fault('Expected a request.')
  if (body.type === 'create') {
    await limitCreation(db, address, now)
    const { room, access } = await createRoom(body.setup, now)
    const g = room.game
    await db.prepare('INSERT INTO games(id,state,version,deadline,updated) VALUES(?,?,?,?,?)')
      .bind(g.id, JSON.stringify(room), g.version, deadline(g), now).run()
    return { view: publicView(room, room.owner, now), access }
  }
  if (!['read','act'].includes(body.type) || typeof body.id !== 'string' || !validId.test(body.id) ||
    typeof body.key !== 'string' || body.key !== '' && !validKey.test(body.key))
    throw new Fault('Invalid game link.')
  if (body.version !== undefined && (!Number.isSafeInteger(body.version) || body.version < 1))
    throw new Fault('Invalid game version.')
  const identity = await identityFor(body.key)
  // Avoid transferring/decoding a whole match for each unchanged poll.
  const row = await db.prepare(`SELECT CASE WHEN version=? AND (deadline IS NULL OR deadline>?)
    THEN NULL ELSE state END AS state FROM games WHERE id=? AND updated>=?`)
    .bind(body.type === 'read' && body.version ? body.version : -1, now, body.id, now - retention)
    .first<{ state: string | null }>()
  if (!row) throw new Fault('Game not found. Check the link or start a new game.', 404)
  if (!row.state) return { unchanged: true as const, now }
  const room = JSON.parse(row.state) as Room
  const game = room.game
  const before = game.version
  roleOf(room, identity)
  if (expire(game, now)) await save(db, room, before)
  else if (body.type === 'act') {
    if (body.version !== before) throw new Fault('The game just changed. Refreshing the board.', 409)
    command(room, identity, body.command, now)
    await save(db, room, before)
  }
  return { view: publicView(room, identity, now) }
}

async function parseBody(request: Request): Promise<RequestBody> {
  const limit = 4096
  if (Number(request.headers.get('content-length')) > limit) throw new Fault('Request too large.', 413)
  const reader = request.body?.getReader()
  if (!reader) throw new Fault('Empty request.')
  let length = 0
  let text = ''
  const decoder = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > limit) {
      await reader.cancel()
      throw new Fault('Request too large.', 413)
    }
    text += decoder.decode(value, { stream: true })
  }
  try { return JSON.parse(text + decoder.decode()) as RequestBody }
  catch { throw new Fault('Invalid game request.') }
}

export async function handle(request: Request, db: Database, extraOrigin = ''): Promise<Response> {
  const origin = request.headers.get('origin')
  const sameOrigin = new URL(request.url).origin
  const allowed = new Set([sameOrigin, GITHUB_ORIGIN, extraOrigin].filter(Boolean))
  const headers = new Headers({
    'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff', 'vary': 'Origin',
  })
  if (origin && !allowed.has(origin)) return Response.json({ error: 'Origin not allowed.' }, { headers, status: 403 })
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS, GET')
    headers.set('Access-Control-Allow-Headers', 'Content-Type')
    headers.set('Access-Control-Max-Age', '86400')
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  try {
    if (request.method === 'GET') {
      await db.prepare('SELECT id FROM games LIMIT 1').bind().first()
      return Response.json({ ready: true }, { headers })
    }
    if (request.method !== 'POST') throw new Fault('Use POST.', 405)
    const result = await dispatch(await parseBody(request), db, request.headers.get('cf-connecting-ip') ?? 'local', Date.now())
    return Response.json(result, { headers })
  } catch (err) {
    if (err instanceof Fault) return Response.json({ error: err.message }, { headers, status: err.status })
    // Never send or log request bodies, seat credentials or raw database errors.
    console.error('Rookery storage failure', err instanceof Error ? err.name : 'unknown')
    return Response.json({ error: 'Game service temporarily unavailable. Please retry.' }, { headers, status: 503 })
  }
}
