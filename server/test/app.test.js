import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'

test('la página de campeones se puede abrir directamente en producción', async () => {
  const app = createApp({
    clientDist: path.resolve(import.meta.dirname, '..', '..', 'client'),
    timezone: 'America/Bogota',
  })

  const response = await request(app).get('/campeones').expect(200).expect('Content-Type', /html/)
  assert.match(response.text, /<div id="root">/)
  await request(app).get('/admin').expect(200)
  await request(app).get('/api/ruta-inexistente').expect(404)
})

test('la sesión administrativa sobrevive a las peticiones y se revoca al cerrar sesión', async () => {
  const players = [{ id: 1, name: 'Ana', replayAllowed: false }]
  const queries = []
  const app = createApp({
    pool: {
      query: async () => ({ rows: players }),
      connect: async () => ({
        query: async (sql, params) => {
          queries.push({ sql, params })
          return { rowCount: 1 }
        },
        release: () => {},
      }),
    },
    ensureDatabase: async () => {},
    adminUser: 'admin',
    adminPassword: 'secreto',
  })

  await request(app).get('/api/admin/players').expect(401)
  await request(app).post('/api/admin/session').auth('admin', 'incorrecta').expect(401)
  const login = await request(app).post('/api/admin/session').auth('admin', 'secreto').expect(200)
  assert.deepEqual(login.body.players, players)
  assert.ok(login.body.expiresAt > Date.now())
  const cookie = login.headers['set-cookie'][0]
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /SameSite=Strict/i)
  assert.match(cookie, /Max-Age=3600/i)
  assert.doesNotMatch(cookie, /secreto/)
  assert.match(login.body.csrfToken, /^[a-f0-9]{64}$/)
  assert.doesNotMatch(cookie, new RegExp(login.body.csrfToken))

  const restored = await request(app).get('/api/admin/players').set('Cookie', cookie).expect(200)
  assert.deepEqual(restored.body, login.body)
  await request(app).get('/api/admin/players')
    .set('Cookie', 'huellas_admin_session=token-invalido').expect(401)
  await request(app).post('/api/admin/players/1/replay').set('Cookie', cookie)
    .set('Origin', 'https://otro.example').expect(403)
  await request(app).post('/api/admin/players/1/replay').set('Cookie', cookie)
    .set('X-CSRF-Token', 'a'.repeat(64)).expect(403)
  assert.equal(queries.length, 0)
  await request(app).post('/api/admin/players/1/replay').set('Cookie', cookie)
    .set('Host', 'localhost:3001').set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', login.body.csrfToken).expect(204)
  assert.ok(queries.some(({ sql, params }) => sql.startsWith('UPDATE players') && params[0] === 1))
  await request(app).delete('/api/admin/session').set('Cookie', cookie).expect(403)
  const logout = await request(app).delete('/api/admin/session').set('Cookie', cookie)
    .set('Host', 'localhost:3001').set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', restored.body.csrfToken).expect(204)
  assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/i)
  await request(app).get('/api/admin/players').set('Cookie', cookie).expect(401)
  await request(app).get('/api/admin/players').auth('admin', 'secreto').expect(200)

  const secureLogin = await request(app).post('/api/admin/session')
    .set('Host', 'admin.example').auth('admin', 'secreto').expect(200)
  assert.match(secureLogin.headers['set-cookie'][0], /;\s*Secure/i)
})

test('la sesión administrativa vence exactamente después de una hora', async (t) => {
  const app = createApp({
    pool: { query: async () => ({ rows: [] }) },
    ensureDatabase: async () => {},
    adminUser: 'admin',
    adminPassword: 'secreto',
  })
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const login = await request(app).post('/api/admin/session').auth('admin', 'secreto').expect(200)
  assert.equal(login.body.expiresAt, now + 60 * 60_000)
  const cookie = login.headers['set-cookie'][0]
  t.mock.method(Date, 'now', () => now + 60 * 60_000 - 1)
  await request(app).get('/api/admin/players').set('Cookie', cookie).expect(200)
  t.mock.method(Date, 'now', () => now + 60 * 60_000)
  await request(app).get('/api/admin/players').set('Cookie', cookie).expect(401)
})
