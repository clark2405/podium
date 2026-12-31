import { useState, type CSSProperties } from 'react'
import type { Race } from './Scorecard'
import { when } from './format'
import type { Playground } from './playground'
import { team } from './teams'

type Saved = Record<string, string[]>
const KEY = 'podium-picks'

function read(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function Picks({ race, finished }: { race: Playground; finished: Race[] }) {
  const [saved, setSaved] = useState(read)
  const [problem, setProblem] = useState(false)
  const picks = saved[race.race_id] ?? []
  const open = Date.now() < Date.parse(race.start)

  function toggle(id: string) {
    if (Date.now() >= Date.parse(race.start)) return
    const next = picks.includes(id) ? picks.filter((pick) => pick !== id) : [...picks, id]
    if (next.length > 3) return
    const all = { ...saved, [race.race_id]: next }
    setSaved(all)
    try {
      localStorage.setItem(KEY, JSON.stringify(all))
      setProblem(false)
    } catch {
      setProblem(true)
    }
  }

  const scored = finished
    .filter((old) => old.scores && saved[old.race_id]?.length === 3)
    .map((old) => ({
      race: old,
      right: old.drivers.filter((driver) => driver.podium && saved[old.race_id].includes(driver.driver_id)).length,
    }))
  const mine = scored.reduce((sum, { right }) => sum + right, 0)
  const models = scored.reduce((sum, { race: old }) => sum + old.scores!.model.right, 0)

  const left = 3 - picks.length
  return (
    <section id="picks">
      <h2>Your podium for the next race</h2>
      <p>
        Pick the three drivers you expect on the podium at the {race.name}, in any order. You can change them
        until the race starts on {when(race.start)}.
      </p>
      <p role="status">
        <strong>
          {!open
            ? 'The race has started, so picks are closed.'
            : left > 0
              ? `${left} ${left === 1 ? 'pick' : 'picks'} left`
              : 'Your picks are in. Tap one to change it.'}
        </strong>
      </p>
      <div className="picks">
        {race.drivers.map((driver) => {
          const chosen = picks.includes(driver.driver_id)
          return (
            <button
              key={driver.driver_id}
              type="button"
              aria-pressed={chosen}
              disabled={!open || (!chosen && left === 0)}
              onClick={() => toggle(driver.driver_id)}
              style={{ '--team': team(driver.team_id).color } as CSSProperties}
            >
              {chosen && <span aria-hidden="true">✓ </span>}
              {driver.name}
            </button>
          )
        })}
      </div>
      {scored.length > 0 && (
        <>
          <p>
            So far you have <strong>{mine}</strong> of {scored.length * 3} right, and the model has{' '}
            <strong>{models}</strong>.
          </p>
          <ul>
            {scored.map(({ race: old, right }) => (
              <li key={old.race_id}>
                {old.name} {old.season}: you {right}, model {old.scores!.model.right}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="quiet">
        {problem
          ? 'Your browser did not allow saving, so your picks will be gone when you close the page.'
          : 'Your picks are only saved in this browser, and nobody else can see them.'}
      </p>
    </section>
  )
}
