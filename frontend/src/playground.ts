export type Entry = {
  driver_id: string
  name: string
  code: string
  team_id: string
  driver_form: number
  team_form: number
  latest_races: { season: number; name: string; grid: number | null; outcome: string; podium: boolean }[]
}
export type Playground = {
  race_id: number
  name: string
  start: string
  weights: number[]
  intercept: number
  drivers: Entry[]
}

/** The model itself: the same sum as in backend/podium/model.py, with the clues in the same order. */
export function chanceAt(place: number, driver: Entry, { weights, intercept }: Playground) {
  const near = Math.log(place)
  // Qualifying and practice are taken to be in the order of the grid.
  const clues = [place, near, near, near, driver.driver_form, driver.team_form]
  const total = clues.reduce((sum, clue, index) => sum + clue * weights[index], intercept)
  return 1 / (1 + Math.exp(-total))
}

export function move<T>(list: T[], from: number, to: number) {
  const moved = [...list]
  moved.splice(to, 0, ...moved.splice(from, 1))
  return moved
}
