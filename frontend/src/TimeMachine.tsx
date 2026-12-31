import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { chanceText, outcomeText } from './format'
import { loadGames, modelPicks, type Games, type PastRace, type Row } from './games'
import { Steps } from './Steps'
import { team } from './teams'

const LISTED = 5

function surprises(races: PastRace[]) {
  const all = races.flatMap((race) => race.drivers.map((row) => ({ race, row })))
  return {
    unexpected: all
      .filter(({ row }) => row[5] > 0)
      .sort((a, b) => a.row[4] - b.row[4])
      .slice(0, LISTED),
    missed: all
      .filter(({ row }) => row[5] === 0)
      .sort((a, b) => b.row[4] - a.row[4])
      .slice(0, LISTED),
  }
}

export function TimeMachine() {
  const [games, setGames] = useState<Games | null>(null)
  const [failed, setFailed] = useState(false)
  const [index, setIndex] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const lists = useMemo(() => games && surprises(games.races), [games])

  useEffect(() => {
    loadGames()
      .then((loaded) => {
        setGames(loaded)
        setIndex(loaded.races.length - 1)
      })
      .catch(() => setFailed(true))
  }, [])

  if (!games || !lists) {
    return (
      <section id="past">
        <h2>Time machine</h2>
        <p role="status">{failed ? 'The past races could not be loaded. Reload the page to try again.' : 'Loading…'}</p>
      </section>
    )
  }

  const { races } = games
  const race = races[index]
  const seasons = [...new Set(races.map(({ season }) => season))].reverse()
  const favourites = modelPicks(race)
  const right = race.drivers.filter(([id, , , , , place]) => place > 0 && favourites.includes(id)).length
  const podium = race.drivers.filter((row) => row[5] > 0).sort((a, b) => a[5] - b[5])
  const byChance = [...race.drivers].sort((a, b) => b[4] - a[4])

  function open(next: PastRace) {
    setIndex(races.indexOf(next))
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }

  const list = (title: string, about: string, items: { race: PastRace; row: Row }[]) => (
    <div>
      <h3>{title}</h3>
      <p className="quiet">{about}</p>
      <ul className="surprises">
        {items.map(({ race: other, row }) => (
          <li key={`${other.id} ${row[0]}`}>
            <button type="button" onClick={() => open(other)}>
              <b>{chanceText(row[4])}</b>
              <span>
                {games.drivers[row[0]]}
                <span className="quiet">
                  {other.name.replace('Grand Prix', 'GP')} {other.season},{' '}
                  {row[2] ? `started ${row[2]}` : 'pit lane start'},{' '}
                  {/^\d+$/.test(row[6]) ? `finished ${row[6]}` : outcomeText(row[6]).toLowerCase()}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <section id="past">
      <h2>Time machine</h2>
      <p>
        Go back to any race since {races[0].season}. See what the model would have expected, knowing only the races
        before it, and what really happened.
      </p>
      <div className="travel">
        <label>
          Season
          <select
            value={race.season}
            onChange={(event) => setIndex(races.findIndex(({ season }) => season === Number(event.target.value)))}
          >
            {seasons.map((season) => (
              <option key={season}>{season}</option>
            ))}
          </select>
        </label>
        <label>
          Race
          <select value={index} onChange={(event) => setIndex(Number(event.target.value))}>
            {races.map(
              (other, position) =>
                other.season === race.season && (
                  <option key={other.id} value={position}>
                    {other.name}
                  </option>
                ),
            )}
          </select>
        </label>
        <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0}>
          Earlier
        </button>
        <button type="button" onClick={() => setIndex(index + 1)} disabled={index === races.length - 1}>
          Later
        </button>
      </div>

      <h3 ref={heading} tabIndex={-1} className="race-name">
        {race.name} {race.season}
      </h3>
      <p role="status">The model had {right} of its 3 favourites on the podium.</p>
      <Steps
        label="The real podium"
        drivers={podium.map(([id, teamId, , , chance]) => ({
          driver_id: id,
          name: games.drivers[id],
          team_id: teamId,
          chance,
        }))}
      />
      <p className="quiet center">The real podium, with the chance the model would have given each driver.</p>
      <details>
        <summary>Show every driver</summary>
        <table className="tower">
          <thead>
            <tr>
              <th scope="col">Driver</th>
              <th scope="col">Grid</th>
              <th scope="col" className="bar-head">
                Model
              </th>
              <th scope="col">Finish</th>
            </tr>
          </thead>
          <tbody>
            {byChance.map(([id, teamId, grid, , chance, place, outcome]) => (
              <tr key={id}>
                <th scope="row" style={{ '--team': team(teamId).color } as CSSProperties}>
                  <span className="driver">{games.drivers[id]}</span>{' '}
                  <span className="quiet">{games.teams[teamId]}</span>
                </th>
                <td>{grid ?? 'Pit'}</td>
                <td>
                  <div className="chance">
                    <span className="track" aria-hidden="true">
                      <span style={{ width: `${chance * 100}%` }} />
                    </span>
                    <span className="value">{chanceText(chance)}</span>
                  </div>
                </td>
                <td title={outcomeText(outcome)}>{place > 0 ? <strong>✓ {outcome}</strong> : outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <div className="two">
        {list('Biggest surprises', 'The lowest chances that still became a podium.', lists.unexpected)}
        {list('Favourites who missed out', 'The highest chances that did not.', lists.missed)}
      </div>
    </section>
  )
}
