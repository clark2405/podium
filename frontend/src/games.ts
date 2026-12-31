import { load } from './api'

export type Row = [
  id: string,
  team: string,
  grid: number | null,
  podiums: number,
  chance: number,
  place: number,
  outcome: string,
]
export type PastRace = { id: number; season: number; name: string; drivers: Row[] }
export type Games = { drivers: Record<string, string>; teams: Record<string, string>; races: PastRace[] }

let loading: Promise<Games> | undefined

/** The past races, loaded once for the game and the time machine together. */
export function loadGames(): Promise<Games> {
  loading ??= load<Games | null>('games').then((games) => {
    if (!games?.races.length) throw new Error('No races')
    return games
  })
  loading.catch(() => (loading = undefined)) // So that a next try can work.
  return loading
}

export const modelPicks = (race: PastRace) =>
  [...race.drivers]
    .sort((a, b) => b[4] - a[4])
    .slice(0, 3)
    .map(([id]) => id)
