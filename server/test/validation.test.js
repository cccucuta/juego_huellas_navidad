import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { resolveTimezone } from '../src/config.js'
import { HttpError } from '../src/http-error.js'
import { normalizePlayerName, parseGamePayload, parseLimit, parsePeriod } from '../src/validation.js'

const valid = { playerName: 'Ana', score: 120, maxCombo: 7, hits: 12, level: 2, durationMs: 61000, inputMode: 'camera' }

describe('normalizePlayerName', () => {
  test('recorta, colapsa espacios y quita caracteres de control', () => {
    assert.equal(normalizePlayerName('  Juan \t  Pablo\u0007 '), 'Juan Pablo')
  })
  test('devuelve cadena vacía si no es texto', () => {
    assert.equal(normalizePlayerName(42), '')
    assert.equal(normalizePlayerName(undefined), '')
  })
})

describe('parseGamePayload', () => {
  test('acepta una partida válida', () => {
    assert.deepEqual(parseGamePayload(valid), valid)
  })

  test('acepta el nivel máximo del juego y rechaza niveles superiores', () => {
    assert.equal(parseGamePayload({ ...valid, level: 20 }).level, 20)
    assert.throws(() => parseGamePayload({ ...valid, level: 21 }), HttpError)
  })

  test('aplica valores por defecto a los campos opcionales', () => {
    assert.deepEqual(parseGamePayload({ playerName: 'Ana', score: 0 }), {
      playerName: 'Ana', score: 0, maxCombo: 0, hits: 0, level: 1, durationMs: 0, inputMode: 'mouse',
    })
  })

  test('cuenta emojis como un solo carácter', () => {
    assert.equal(parseGamePayload({ ...valid, playerName: '🎅'.repeat(24) }).playerName, '🎅'.repeat(24))
  })

  test('rechaza datos inválidos con el detalle de cada campo', () => {
    assert.throws(
      () => parseGamePayload({ playerName: '   ', score: -5, level: 21, inputMode: 'joystick', hits: 1.5 }),
      (err) => {
        assert.ok(err instanceof HttpError)
        assert.equal(err.status, 400)
        assert.equal(err.details.length, 5)
        return true
      },
    )
  })

  test('rechaza nombres demasiado largos y cuerpos que no son objetos', () => {
    assert.throws(() => parseGamePayload({ ...valid, playerName: 'x'.repeat(25) }), HttpError)
    assert.throws(() => parseGamePayload(null), HttpError)
    assert.throws(() => parseGamePayload([valid]), HttpError)
  })

  test('rechaza puntajes enviados como texto', () => {
    assert.throws(() => parseGamePayload({ ...valid, score: '100' }), HttpError)
  })
})

describe('parámetros de la tabla', () => {
  test('period: hoy por defecto, solo today|all', () => {
    assert.equal(parsePeriod(undefined), 'today')
    assert.equal(parsePeriod('all'), 'all')
    assert.throws(() => parsePeriod('week'), HttpError)
    assert.throws(() => parsePeriod(['today', 'all']), HttpError)
  })

  test('limit: 10 por defecto, entre 1 y 50', () => {
    assert.equal(parseLimit(undefined), 10)
    assert.equal(parseLimit('25'), 25)
    assert.throws(() => parseLimit('0'), HttpError)
    assert.throws(() => parseLimit('51'), HttpError)
    assert.throws(() => parseLimit('abc'), HttpError)
  })
})

describe('resolveTimezone', () => {
  test('acepta nombres IANA', () => {
    assert.equal(resolveTimezone('America/Bogota'), 'America/Bogota')
    assert.equal(resolveTimezone('UTC'), 'UTC')
  })
  test('rechaza desfases numéricos y nombres inexistentes', () => {
    assert.throws(() => resolveTimezone('+05:00'))
    assert.throws(() => resolveTimezone('Marte/Olympus'))
  })
})
