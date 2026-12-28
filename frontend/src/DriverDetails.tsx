import { useEffect, useRef, type CSSProperties } from 'react'
import { chanceText, percent } from './format'
import { chanceAt, type Entry, type Playground } from './playground'
import { team } from './teams'

const OUTCOMES: Record<string, string> = {
  DNF: 'Did not finish',
  DNS: 'Did not start',
  DSQ: 'Disqualified',
  NC: 'Not classified',
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** How far a clue moves the chance, in percentage points. */
function Effect({ points }: { points: number }) {
  const rounded = Math.round(points * 100)
  if (rounded === 0) return <>No real difference</>
  return (
    <>
      {rounded > 0 ? '+' : '−'}
      {Math.abs(rounded)} {Math.abs(rounded) === 1 ? 'point' : 'points'}
    </>
  )
}

export function DriverDetails({
  driver,
  place,
  model,
  onClose,
}: {
  driver: Entry
  place: number
  model: Playground
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
  }, [])

  const { name: teamName, color } = team(driver.team_id)
  const chance = chanceAt(place, driver, model)
  const middle = Math.ceil(model.drivers.length / 2)
  const usual = {
    driver_form: average(model.drivers.map((other) => other.driver_form)),
    team_form: average(model.drivers.map((other) => other.team_form)),
  }
  const races = driver.latest_races
  const lastFive = races.slice(0, 5)
  const recentPodiums = lastFive.filter((race) => race.podium).length

  return (
    <dialog
      ref={dialog}
      aria-labelledby="driver-name"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <div className="sheet">
        <div className="sheet-head" style={{ '--team': color } as CSSProperties}>
          <div>
            <h2 id="driver-name">{driver.name}</h2>
            <span className="quiet">{teamName}</span>
          </div>
          <button type="button" onClick={() => dialog.current!.close()}>
            Close
          </button>
        </div>

        <p>
          <b className="big">{chanceText(chance)}</b> chance of a podium from place {place} on your grid.
        </p>

        <h3>From every starting place</h3>
        <ol className="places">
          {model.drivers.map((_, index) => {
            const here = chanceAt(index + 1, driver, model)
            return (
              <li key={index} className={index + 1 === place ? 'now' : undefined} title={`Place ${index + 1}: ${chanceText(here)}`}>
                <span className="column" aria-hidden="true">
                  <span style={{ height: `${here * 100}%` }} />
                </span>
                <span>
                  <span className="sr-only">Place </span>
                  {index + 1}
                  <span className="sr-only">: {chanceText(here)}</span>
                </span>
              </li>
            )
          })}
        </ol>
        <p className="quiet">
          1st: {chanceText(chanceAt(1, driver, model))}, 3rd: {chanceText(chanceAt(3, driver, model))}, 10th:{' '}
          {chanceText(chanceAt(10, driver, model))}. Your grid is highlighted.
        </p>

        <h3>What is behind it</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Clue</th>
              <th scope="col">Now</th>
              <th scope="col">Effect</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Starting place</th>
              <td>{place}</td>
              <td>
                <Effect points={chance - chanceAt(middle, driver, model)} />
              </td>
            </tr>
            <tr>
              <th scope="row">Driver's form</th>
              <td>{percent(driver.driver_form)}</td>
              <td>
                <Effect points={chance - chanceAt(place, { ...driver, driver_form: usual.driver_form }, model)} />
              </td>
            </tr>
            <tr>
              <th scope="row">Team's form</th>
              <td>{percent(driver.team_form)}</td>
              <td>
                <Effect points={chance - chanceAt(place, { ...driver, team_form: usual.team_form }, model)} />
              </td>
            </tr>
          </tbody>
        </table>
        <p className="quiet">
          Form is the share of podiums in the last 5 races. The effect compares the chance with starting from
          place {middle}, or with average form, while the rest stays the same. The effects do not add up to the
          chance.
        </p>

        <h3>Latest races</h3>
        {races.length === 0 ? (
          <p>No races since 2010 in the data yet.</p>
        ) : (
          <>
            <p>
              {recentPodiums} {recentPodiums === 1 ? 'podium' : 'podiums'} in the last {lastFive.length}{' '}
              {lastFive.length === 1 ? 'race' : 'races'}.
            </p>
            <table>
              <thead>
                <tr>
                  <th scope="col">Race</th>
                  <th scope="col">Grid</th>
                  <th scope="col">Finish</th>
                </tr>
              </thead>
              <tbody>
                {races.map((race) => (
                  <tr key={`${race.season} ${race.name}`}>
                    <th scope="row">
                      {race.name.replace('Grand Prix', 'GP')} <span className="quiet">{race.season}</span>
                    </th>
                    <td>{race.grid ?? 'Pit lane'}</td>
                    <td>
                      {race.podium ? <strong>✓ {race.outcome}</strong> : (OUTCOMES[race.outcome] ?? race.outcome)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </dialog>
  )
}
