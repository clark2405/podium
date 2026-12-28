import { useEffect, useState } from 'react'
import { percent } from './format'
import { GridBuilder } from './GridBuilder'
import { Picks } from './Picks'
import type { Playground } from './playground'
import { Countdown } from './Countdown'
import { Scorecard, type ScorecardData } from './Scorecard'

type Score = { races: number; hit_rate: number; all_three_right: number }
type Baseline = { overall: Score; seasons: (Score & { season: number })[] }
type Comparison = { races: number; model_hit_rate: number; guess_hit_rate: number }
type Model = { overall: Comparison; seasons: (Comparison & { season: number })[] }

const UNREACHABLE = import.meta.env.PROD
  ? 'The page could not load its data. Try again in a moment.'
  : 'The backend cannot be reached. Start it first, then reload this page.'

// Online there is no backend: the answers are files, saved when the page was built.
const address = (name: string) =>
  import.meta.env.PROD ? `${import.meta.env.BASE_URL}api/${name}.json` : `/api/${name}`

async function load<T>(name: string): Promise<T> {
  const response = await fetch(address(name))
  if (response.ok) return response.json()
  const body = await response.json().catch(() => null)
  throw new Error(typeof body?.detail === 'string' ? body.detail : UNREACHABLE)
}

const explain = (error: unknown) =>
  error instanceof Error && !(error instanceof TypeError) ? error.message : UNREACHABLE

export function App() {
  const [baseline, setBaseline] = useState<Baseline>()
  const [model, setModel] = useState<Model>()
  const [scorecard, setScorecard] = useState<ScorecardData>()
  const [playground, setPlayground] = useState<Playground | null>(null)
  const [scorecardProblem, setScorecardProblem] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [modelProblem, setModelProblem] = useState<string>()

  useEffect(() => {
    load<Baseline>('baseline').then(setBaseline).catch((error) => setProblem(explain(error)))
    load<ScorecardData>('scorecard').then(setScorecard).catch((error) => setScorecardProblem(explain(error)))
    // Without it the rest of the page still works, so a problem here stays silent.
    load<Playground | null>('playground').then(setPlayground).catch(() => {})
    load<Model>('model').then(setModel).catch((error) => setModelProblem(explain(error)))
  }, [])

  return (
    <main>
      <header>
        <h1>Podium</h1>
        <p>Each driver's chance of a top-three finish, locked in before the race starts.</p>
      </header>
      {scorecard?.next_race && <Countdown {...scorecard.next_race} />}
      {playground && <GridBuilder {...playground} />}
      {playground && scorecard && <Picks race={playground} finished={scorecard.races} />}
      {scorecard ? <Scorecard {...scorecard} /> : <p role="status">{scorecardProblem ?? 'Loading…'}</p>}
      {model ? <FirstModel {...model} /> : <p role="status">{modelProblem ?? 'Loading…'}</p>}
      {baseline ? <SimpleGuess {...baseline} /> : <p role="status">{problem ?? 'Loading…'}</p>}
      <footer className="quiet">
        Race data: <a href="https://github.com/f1db/f1db">F1DB</a>, licensed under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.{' '}
        <a href="https://github.com/clark2405/podium">See the code</a>. Not connected to Formula 1 or any team.
      </footer>
    </main>
  )
}

function SimpleGuess({ overall, seasons }: Baseline) {
  return (
    <section>
      <h2>The guess to beat</h2>
      <p>
        Always picking the first three on the grid gets <strong>{percent(overall.hit_rate)}</strong> of the
        picks right. All three were right in {overall.all_three_right} of {overall.races} races since{' '}
        {seasons[0].season}.
      </p>
    </section>
  )
}

// The chart runs from 50% to 80%. Dots, unlike bars, do not need to start at zero.
const LOW = 0.5
const HIGH = 0.8
const place = (share: number) => `${Math.min(100, Math.max(0, ((share - LOW) / (HIGH - LOW)) * 100))}%`

function FirstModel({ overall, seasons }: Model) {
  return (
    <section>
      <h2>How good is the model?</h2>
      <p>
        Tested on {overall.races} races since {seasons[0].season}, learning only from earlier races each
        time. Its three favourites reached the podium{' '}
        <strong>{(overall.model_hit_rate * 100).toFixed(1)}%</strong> of the time, against{' '}
        {(overall.guess_hit_rate * 100).toFixed(1)}% for simply picking the first three on the grid. That is
        about level.
      </p>
      <table className="seasons">
        <caption>Share of picks that reached the podium</caption>
        <thead>
          <tr>
            <th scope="col">Season</th>
            <td className="axis" aria-hidden="true">
              <span>{percent(LOW)}</span>
              <span>{percent(HIGH)}</span>
            </td>
            <th scope="col">
              <i className="dot model" /> Model
            </th>
            <th scope="col">
              <i className="dot guess" /> Guess
            </th>
          </tr>
        </thead>
        <tbody>
          {[...seasons].reverse().map((row) => (
            <tr key={row.season} title={`${row.season}: ${row.races} races`}>
              <th scope="row">{row.season}</th>
              <td className="plot" aria-hidden="true">
                <span className="line">
                  <i className="dot guess" style={{ left: place(row.guess_hit_rate) }} />
                  <i className="dot model" style={{ left: place(row.model_hit_rate) }} />
                </span>
              </td>
              <td>{percent(row.model_hit_rate)}</td>
              <td>{percent(row.guess_hit_rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
