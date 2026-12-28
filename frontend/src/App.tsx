import { useEffect, useState } from 'react'

type Score = { races: number; hit_rate: number; all_three_right: number }
type Baseline = { overall: Score; seasons: (Score & { season: number })[] }

const UNREACHABLE = 'The backend cannot be reached. Start it first, then reload this page.'

const percent = (share: number) => `${Math.round(share * 100)}%`

async function loadBaseline(): Promise<Baseline> {
  const response = await fetch('/api/baseline')
  if (response.ok) return response.json()
  const body = await response.json().catch(() => null)
  throw new Error(typeof body?.detail === 'string' ? body.detail : UNREACHABLE)
}

export function App() {
  const [baseline, setBaseline] = useState<Baseline>()
  const [problem, setProblem] = useState<string>()

  useEffect(() => {
    loadBaseline()
      .then(setBaseline)
      .catch((error) => setProblem(error instanceof TypeError ? UNREACHABLE : error.message))
  }, [])

  return (
    <main>
      <h1>Podium</h1>
      <p>Each driver's chance of a top-three finish, locked in before the race starts.</p>
      {baseline ? <SimpleGuess {...baseline} /> : <p role="status">{problem ?? 'Loading…'}</p>}
    </main>
  )
}

function SimpleGuess({ overall, seasons }: Baseline) {
  return (
    <section>
      <h2>The guess to beat</h2>
      <p>
        If you always pick the first three on the grid, <strong>{percent(overall.hit_rate)}</strong> of your
        picks reach the podium. All three were right in {overall.all_three_right} of {overall.races} races.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Season</th>
            <th scope="col">Races</th>
            <th scope="col">Picks right</th>
            <th scope="col">All three right</th>
          </tr>
        </thead>
        <tbody>
          {[...seasons].reverse().map((row) => (
            <tr key={row.season}>
              <th scope="row">{row.season}</th>
              <td>{row.races}</td>
              <td>{percent(row.hit_rate)}</td>
              <td>{row.all_three_right}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Race data: <a href="https://github.com/f1db/f1db">F1DB</a>, licensed under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      </p>
    </section>
  )
}
