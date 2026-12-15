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
