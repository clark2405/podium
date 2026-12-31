import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { load } from './api'
import { Steps } from './Steps'
import { team } from './teams'

type Row = [id: string, team: string, grid: number | null, podiums: number, chance: number, place: number]
type PastRace = { id: number; season: number; name: string; drivers: Row[] }
type Games = { drivers: Record<string, string>; teams: Record<string, string>; races: PastRace[] }
type Score = { you: number; model: number; seen: number[] }

const KEY = 'podium-game'
const EMPTY: Score = { you: 0, model: 0, seen: [] }

function readScore(): Score {
  try {
    const { you, model, seen } = JSON.parse(localStorage.getItem(KEY) ?? '')
    if (Number.isInteger(you) && Number.isInteger(model) && Array.isArray(seen)) return { you, model, seen }
  } catch {
    // Nothing saved yet, or it was damaged: start from zero.
  }
  return EMPTY
}

function saveScore(score: Score) {
  try {
    localStorage.setItem(KEY, JSON.stringify(score))
  } catch {
    // Without storage the score lasts until the page is closed.
  }
}

/** A race that was not played yet, or any race once all of them were. */
function drawRace(races: PastRace[], seen: number[]) {
  const fresh = races.filter((race) => !seen.includes(race.id))
  const from = fresh.length > 0 ? fresh : races
  return from[Math.floor(Math.random() * from.length)]
}

const modelPicks = (race: PastRace) =>
  [...race.drivers].sort((a, b) => b[4] - a[4]).slice(0, 3).map(([id]) => id)

const countRight = (race: PastRace, picks: string[]) =>
  race.drivers.filter(([id, , , , , place]) => place > 0 && picks.includes(id)).length

export function Game() {
  const [games, setGames] = useState<Games | null>(null)
  const [race, setRace] = useState<PastRace | null>(null)
  const [picks, setPicks] = useState<string[]>([])
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState(readScore)
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const heading = useRef<HTMLHeadingElement>(null)

  // Each new step starts at the top, where the text has changed.
  useEffect(() => {
    if (!race) return
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }, [race, shown])

  async function start() {
    setState('loading')
    try {
      const loaded = await load<Games | null>('games')
      if (!loaded?.races.length) throw new Error('No races')
      setGames(loaded)
      setRace(drawRace(loaded.races, score.seen))
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  function toggle(id: string) {
    if (picks.includes(id)) setPicks(picks.filter((pick) => pick !== id))
    else if (picks.length < 3) setPicks([...picks, id])
  }

  function check() {
    if (!race || shown || picks.length !== 3) return
    const next = {
      you: score.you + countRight(race, picks),
      model: score.model + countRight(race, modelPicks(race)),
      seen: [...score.seen, race.id],
    }
    setScore(next)
    saveScore(next)
    setShown(true)
  }

  function nextRace() {
    setRace(drawRace(games!.races, score.seen))
    setPicks([])
    setShown(false)
  }

  function reset() {
    setScore(EMPTY)
    saveScore(EMPTY)
  }

  const played = score.seen.length
  const total = played > 0 && (
    <p className="tally">
      <span>
        <b>{score.you}</b> you
      </span>
      <span>
        <b>{score.model}</b> model
      </span>
      <span className="quiet">
        right picks after {played} {played === 1 ? 'race' : 'races'}
      </span>
    </p>
  )

  if (!race || !games) {
    return (
      <section id="game">
        <h2>Beat the model</h2>
        <p>
          You get the starting grid of a real race, but not which one it was. Pick the three drivers you think
          reached the podium, and see whether you or the model got more right. The model had not seen the race
          either.
        </p>
        {total}
        <p className="buttons">
          <button type="button" className="main-button" onClick={start} disabled={state === 'loading'}>
            {state === 'loading' ? 'Loading…' : played > 0 ? 'Keep playing' : 'Play'}
          </button>
        </p>
        {state === 'failed' && <p role="alert">The races could not be loaded. Try again in a moment.</p>}
      </section>
    )
  }

  const theirs = modelPicks(race)
  const you = countRight(race, picks)
  const model = countRight(race, theirs)
  const nameOf = (id: string) => games.drivers[id]
  const teamOf = (id: string) => games.teams[id]
  const podium = race.drivers.filter((row) => row[5] > 0).sort((a, b) => a[5] - b[5])

  return (
    <section id="game">
      <h2 ref={heading} tabIndex={-1}>
        {shown ? `${race.name} ${race.season}` : `A race from ${race.season}`}
      </h2>
      {shown ? (
        <>
          <p className="verdict">
            {you > model ? 'You beat the model!' : you < model ? 'The model wins this one.' : 'It is a draw.'} You got{' '}
            {you} of 3, the model {model} of 3.
          </p>
          <Steps
            label="The real podium"
            drivers={podium.map(([id, teamId, , , chance]) => ({
              driver_id: id,
              name: nameOf(id),
              team_id: teamId,
              chance,
            }))}
          />
          <p className="quiet center">The real podium, with the chance the model gave each driver.</p>
          <table>
            <thead>
              <tr>
                <th scope="col">Pick</th>
                <th scope="col">You</th>
                <th scope="col">Model</th>
              </tr>
            </thead>
            <tbody>
              {race.drivers
                .filter(([id, , , , , place]) => place > 0 || picks.includes(id) || theirs.includes(id))
                .map(([id, , grid, , , place]) => (
                  <tr key={id}>
                    <th scope="row">
                      {nameOf(id)}{' '}
                      <span className="quiet">
                        {grid ? `started ${grid}` : 'pit lane'}
                        {place > 0 && `, finished ${place}`}
                      </span>
                    </th>
                    {[picks, theirs].map((chosen, index) => (
                      <td key={index}>
                        {!chosen.includes(id) ? (
                          <span className="quiet">–</span>
                        ) : place > 0 ? (
                          <strong>✓ Right</strong>
                        ) : (
                          '✗ Wrong'
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
          {total}
          <p className="buttons">
            <button type="button" className="main-button" onClick={nextRace}>
              Next race
            </button>
            <button type="button" onClick={reset} disabled={played === 0}>
              Reset score
            </button>
          </p>
        </>
      ) : (
        <>
          <p>
            Who reached the podium? This is the starting grid, with how many podiums each driver had in the 5
            races before.
          </p>
          <ol className="lineup">
            {race.drivers.map(([id, teamId, grid, podiums]) => {
              const chosen = picks.includes(id)
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={chosen}
                    disabled={!chosen && picks.length === 3}
                    onClick={() => toggle(id)}
                    style={{ '--team': team(teamId).color } as CSSProperties}
                  >
                    <span className="place">{grid ?? 'Pit'}</span>
                    <span className="who">
                      {nameOf(id)}
                      <span className="quiet">{teamOf(teamId)}</span>
                    </span>
                    <span className="recent" title="Podiums in the 5 races before">
                      {podiums}
                      <span className="quiet">/5</span>
                      <span className="sr-only"> podiums in the 5 races before</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="check">
            <span role="status">{picks.length} of 3 picked</span>
            <button type="button" className="main-button" onClick={check} disabled={picks.length !== 3}>
              Show the result
            </button>
          </div>
        </>
      )}
    </section>
  )
}
