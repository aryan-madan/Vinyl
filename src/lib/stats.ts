import { services } from './services'
import type { Service } from './services'

export type Part = { key: string; minutes: string; genre: string; songs: string; artists: string }

export type Field = 'minutes' | 'genre' | 'songs' | 'artists'

export type Total = { minutes: number; genre: string; songs: string[]; artists: string[]; services: Service[] }

export function split(text: string) {
  return text.split(',').map((item) => item.trim()).filter(Boolean)
}

export function digits(value: number) {
  return Math.round(value).toLocaleString('en-US')
}

function rank(list: string[]) {
  const seen = new Map<string, { name: string; hits: number }>()
  for (const raw of list) {
    const key = raw.toLowerCase()
    const row = seen.get(key)
    if (row) row.hits += 1
    else seen.set(key, { name: raw, hits: 1 })
  }
  return [...seen.values()].sort((a, b) => b.hits - a.hits).map((row) => row.name)
}

export function tally(parts: Part[]): Total {
  const rows = parts.map((part) => ({ part, minutes: Number(part.minutes.replace(/[^\d.]/g, '')) || 0 }))
  const minutes = rows.reduce((sum, row) => sum + row.minutes, 0)
  return {
    minutes: Math.round(minutes),
    genre: rank(rows.map((row) => row.part.genre.trim()).filter(Boolean))[0] ?? '',
    songs: rank(rows.flatMap((row) => split(row.part.songs))),
    artists: rank(rows.flatMap((row) => split(row.part.artists))),
    services: parts.map((part) => services.find((item) => item.key === part.key)).filter((item) => item !== undefined),
  }
}
