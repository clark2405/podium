import { useEffect, useState } from 'react'
import { percent } from './format'
import { GridBuilder } from './GridBuilder'
import { Picks } from './Picks'
import { ModelStory, type Model } from './ModelStory'
import type { Playground } from './playground'
import { Countdown } from './Countdown'
import { Scorecard, type ScorecardData } from './Scorecard'

type Score = { races: number; hit_rate: number; all_three_right: number }
type Baseline = { overall: Score; seasons: (Score & { season: number })[] }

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
        <p>
          A machine learning model gives every Formula 1 driver a chance of reaching the podium, locked in
          before the race starts.
        </p>
      </header>
      {scorecard?.next_race && <Countdown {...scorecard.next_race} />}
      {playground && <GridBuilder {...playground} />}
      {playground && scorecard && <Picks race={playground} finished={scorecard.races} />}
      {model ? <ModelStory {...model} /> : <p role="status">{modelProblem ?? 'Loading…'}</p>}
      {scorecard ? <Scorecard {...scorecard} /> : <p role="status">{scorecardProblem ?? 'Loading…'}</p>}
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
