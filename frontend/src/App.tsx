import { useEffect, useState } from 'react'
import { Scorecard, type ScorecardData } from './Scorecard'

type Score = { races: number; hit_rate: number; all_three_right: number }
type Baseline = { overall: Score; seasons: (Score & { season: number })[] }
type Comparison = { races: number; model_hit_rate: number; guess_hit_rate: number }
type Model = { overall: Comparison; seasons: (Comparison & { season: number })[] }

const UNREACHABLE = import.meta.env.PROD
  ? 'The page could not load its data. Try again in a moment.'
  : 'The backend cannot be reached. Start it first, then reload this page.'

const percent = (share: number) => `${Math.round(share * 100)}%`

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
  const [scorecardProblem, setScorecardProblem] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [modelProblem, setModelProblem] = useState<string>()

  useEffect(() => {
    load<Baseline>('baseline').then(setBaseline).catch((error) => setProblem(explain(error)))
    load<ScorecardData>('scorecard').then(setScorecard).catch((error) => setScorecardProblem(explain(error)))
    load<Model>('model').then(setModel).catch((error) => setModelProblem(explain(error)))
  }, [])

  return (
    <main>
      <h1>Podium</h1>
      <p>Each driver's chance of a top-three finish, locked in before the race starts.</p>
      {baseline ? (
        <>
          {scorecard ? <Scorecard {...scorecard} /> : <p role="status">{scorecardProblem ?? 'Loading…'}</p>}
          <SimpleGuess {...baseline} />
          {model ? <FirstModel {...model} /> : <p role="status">{modelProblem ?? 'Loading…'}</p>}
          <p>
            Race data: <a href="https://github.com/f1db/f1db">F1DB</a>, licensed under{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
          </p>
        </>
      ) : (
        <p role="status">{problem ?? 'Loading…'}</p>
      )}
    </main>
  )
}

function SimpleGuess({ overall, seasons }: Baseline) {
  return (
    <section>
      <h2>The guess to beat</h2>
      <p>
        If you always pick the first three on the grid, <strong>{percent(overall.hit_rate)}</strong> of your
        picks reach the podium. All three were right in {overall.all_three_right} of {overall.races} races
        since {seasons[0].season}.
      </p>
    </section>
  )
}

function FirstModel({ overall, seasons }: Model) {
  return (
    <section>
      <h2>The first model</h2>
      <p>
        Tested on {overall.races} races since {seasons[0].season}, learning only from earlier races each
        time. Its three favourites reached the podium{' '}
        <strong>{(overall.model_hit_rate * 100).toFixed(1)}%</strong> of the time, against{' '}
        {(overall.guess_hit_rate * 100).toFixed(1)}% for the simple guess in the same races.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Season</th>
            <th scope="col">Races</th>
            <th scope="col">Model</th>
            <th scope="col">Simple guess</th>
          </tr>
        </thead>
        <tbody>
          {[...seasons].reverse().map((row) => (
            <tr key={row.season}>
              <th scope="row">{row.season}</th>
              <td>{row.races}</td>
              <td>{percent(row.model_hit_rate)}</td>
              <td>{percent(row.guess_hit_rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
