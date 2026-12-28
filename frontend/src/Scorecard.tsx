import type { CSSProperties } from 'react'
import { Countdown } from './Countdown'
import { chanceText, when } from './format'
import { team } from './teams'

type Driver = {
  driver_id: string
  name: string
  team_id: string
  grid: number | null
  chance: number
  challenger_chance: number
  podium?: boolean
}
type Scores = Record<'model' | 'challenger' | 'guess', { right: number; error: number }>
type Race = {
  race_id: number
  season: number
  name: string
  locked_at?: string
  finished: boolean
  drivers: Driver[]
  scores?: Scores
}
export type ScorecardData = {
  next_race: { name: string; start: string } | null
  totals: { races: number; scores: Scores } | null
  races: Race[]
  replay: Race | null
}

export function Scorecard({ next_race, totals, races, replay }: ScorecardData) {
  const [latest, ...older] = races
  return (
    <>
      {next_race && <Countdown {...next_race} />}

      {latest && (
        <section>
          <p className="quiet">Locked {when(latest.locked_at!)} your time</p>
          <h2>
            {latest.name} {latest.season}
          </h2>
          <Prediction race={latest} />
        </section>
      )}

      {!latest && replay && (
        <section>
          <p className="quiet">
            <strong className="tag">Replay</strong> Made after the race, so it does not count
          </p>
          <h2>
            {replay.name} {replay.season}
          </h2>
          <p>
            No 2027 prediction is locked yet. Until then, this is what the model would have said about the
            latest race, using only what was known before the start.
          </p>
          <Prediction race={replay} />
        </section>
      )}

      {totals && <Totals {...totals} />}

      {older.length > 0 && (
        <section>
          <h2>Earlier predictions</h2>
          {older.map((race) => (
            <details key={race.race_id}>
              <summary>
                {race.name} {race.season}
                <span className="quiet">{outcome(race) ?? 'Waiting for the result'}</span>
              </summary>
              <Tower race={race} />
            </details>
          ))}
        </section>
      )}
    </>
  )
}

const outcome = ({ scores }: Race) =>
  scores &&
  `Model ${scores.model.right} of 3, blend ${scores.challenger.right} of 3, simple guess ${scores.guess.right} of 3`

const CONTENDERS = [
  ['model', 'Model'],
  ['challenger', 'Blend'],
  ['guess', 'Simple guess'],
] as const

function Totals({ races, scores }: { races: number; scores: Scores }) {
  return (
    <section>
      <h2>Head-to-head</h2>
      <p>
        After {races} {races === 1 ? 'race' : 'races'}. The error is the average squared gap between the
        chances and what happened, so lower is better.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Contender</th>
            <th scope="col">Picks right</th>
            <th scope="col">Error</th>
          </tr>
        </thead>
        <tbody>
          {CONTENDERS.map(([key, label]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>
                {scores[key].right} of {races * 3}
              </td>
              <td>{scores[key].error.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Prediction({ race }: { race: Race }) {
  const [first, second, third] = race.drivers
  return (
    <>
      <ol className="steps" aria-label="The three drivers most likely to reach the podium">
        {[first, second, third].map((driver, index) => (
          <li key={driver.driver_id} className={`step step-${index + 1}`}>
            <span className="step-name">{driver.name}</span>
            <span className="quiet">{team(driver.team_id).name}</span>
            <span className="block">
              <b>{chanceText(driver.chance)}</b>
              {race.finished && <span>{driver.podium ? '✓ Podium' : '✗ No podium'}</span>}
            </span>
          </li>
        ))}
      </ol>
      {race.finished && <p className="outcome">{outcome(race)}</p>}
      <Tower race={race} />
      <p className="quiet">
        The percentages are podium chances. The blend averages the model with a stronger one, XGBoost, and
        also looks at recent finishes. It did a little better on old races, but not clearly, so 2027
        compares the two on races neither has seen.
      </p>
    </>
  )
}

function Tower({ race }: { race: Race }) {
  return (
    <table className="tower">
      <thead>
        <tr>
          <th scope="col">Driver</th>
          <th scope="col">Grid</th>
          <th scope="col" className="bar-head">Model</th>
          <th scope="col">Blend</th>
          {race.finished && <th scope="col">Podium</th>}
        </tr>
      </thead>
      <tbody>
        {race.drivers.map((driver) => {
          const { name, color } = team(driver.team_id)
          return (
            <tr key={driver.driver_id}>
              <th scope="row" style={{ '--team': color } as CSSProperties}>
                <span className="driver">{driver.name}</span> <span className="quiet">{name}</span>
              </th>
              <td>{driver.grid ?? 'Pit'}</td>
              <td>
                <div className="chance">
                  <span className="track" aria-hidden="true">
                    <span style={{ width: `${driver.chance * 100}%` }} />
                  </span>
                  <span className="value">{chanceText(driver.chance)}</span>
                </div>
              </td>
              <td>{chanceText(driver.challenger_chance)}</td>
              {race.finished && <td>{driver.podium ? <strong>✓ Yes</strong> : <span className="quiet">No</span>}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
