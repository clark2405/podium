type Driver = {
  driver_id: string
  name: string
  grid: number | null
  chance: number
  podium?: boolean
}
type Race = {
  race_id: number
  season: number
  name: string
  start: string
  locked_at: string
  finished: boolean
  drivers: Driver[]
  model_right?: number
  guess_right?: number
}
export type ScorecardData = {
  next_race: { name: string; start: string } | null
  totals: {
    races: number
    model_right: number
    guess_right: number
    model_error: number
    guess_error: number
  } | null
  races: Race[]
}

const when = (time: string) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })

export function Scorecard({ next_race, totals, races }: ScorecardData) {
  return (
    <section>
      <h2>Locked predictions</h2>
      {next_race && (
        <p>
          Next race: <strong>{next_race.name}</strong>, {when(next_race.start)} your time.
        </p>
      )}
      {races.length === 0 && <p>Nothing is locked yet. Each prediction appears here before its race starts.</p>}
      {totals && (
        <p>
          After {totals.races} {totals.races === 1 ? 'race' : 'races'}, the model has{' '}
          <strong>{totals.model_right}</strong> of {totals.races * 3} picks right and the simple guess has{' '}
          <strong>{totals.guess_right}</strong>. The average error of the chances is{' '}
          {totals.model_error.toFixed(3)} for the model and {totals.guess_error.toFixed(3)} for the simple
          guess; lower is better.
        </p>
      )}
      {races.map((race, index) => (
        <details key={race.race_id} open={index === 0}>
          <summary>
            {race.name} {race.season}:{' '}
            {race.finished
              ? `model ${race.model_right} of 3, simple guess ${race.guess_right} of 3`
              : 'waiting for the result'}
          </summary>
          <p>Locked {when(race.locked_at)} your time.</p>
          <table>
            <thead>
              <tr>
                <th scope="col">Driver</th>
                <th scope="col">Grid</th>
                <th scope="col">Podium chance</th>
                {race.finished && <th scope="col">Podium</th>}
              </tr>
            </thead>
            <tbody>
              {race.drivers.map((driver) => (
                <tr key={driver.driver_id}>
                  <th scope="row">{driver.name}</th>
                  <td>{driver.grid ?? 'Pit lane'}</td>
                  <td>{driver.chance < 0.01 ? 'under 1%' : `${Math.round(driver.chance * 100)}%`}</td>
                  {race.finished && <td>{driver.podium ? 'Yes' : 'No'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
    </section>
  )
}
