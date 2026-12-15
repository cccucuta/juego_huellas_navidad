import { useState, useSyncExternalStore } from 'react'
import { GameEngine } from '../game/engine.js'
import { Sound } from '../game/sound.js'
import { storage } from '../lib/storage.js'

function createEngine() {
  return new GameEngine({
    sound: new Sound(storage.getSoundOn()),
    best: storage.getBest(),
    onGameOver: (result) => {
      if (result.score > storage.getBest()) storage.setBest(result.score)
    },
  })
}

/** Crea el motor una sola vez y devuelve `[engine, view]`; `view` cambia cuando hay algo nuevo que pintar. */
export function useGameEngine() {
  const [engine] = useState(createEngine)
  const view = useSyncExternalStore(engine.subscribe, engine.getSnapshot)
  return [engine, view]
}
