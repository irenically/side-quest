import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { initialize, type Game } from './game'
const key = 'side-quest-world-v1'
export const queryKey = ['demo-world']
let fallback: Game | undefined
export function read(): Game {
  try {
    const stored = localStorage.getItem(key)
    if (stored) return JSON.parse(stored) as Game
    const seed = (fallback ??= initialize())
    localStorage.setItem(key, JSON.stringify(seed))
    return seed
  } catch {
    /* keep an in-memory world when storage is unavailable */
  }
  return (fallback ??= initialize())
}
export function write(game: Game) {
  fallback = game
  try {
    localStorage.setItem(key, JSON.stringify(game))
  } catch {
    /* in-memory fallback */
  }
}
export function useWorld() {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey, queryFn: read, initialData: read, staleTime: Infinity })
  const update = useCallback(
    (fn: (game: Game) => Game) => {
      const next = fn(read())
      write(next)
      client.setQueryData(queryKey, next)
      return next
    },
    [client],
  )
  const refresh = useCallback(() => client.setQueryData(queryKey, read()), [client])
  return { game: data, update, refresh }
}
