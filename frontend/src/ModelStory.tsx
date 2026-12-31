import { percent } from './format'

type Comparison = { races: number; model_hit_rate: number; guess_hit_rate: number }
export type Model = {
  overall: Comparison
  seasons: (Comparison & { season: number })[]
  examples: number
  learned_from: number
  calibration: { low: number; high: number; count: number; said: number; happened: number }[]
}

// One fair test of every approach on the same 275 races, done in December 2026. See the README.
const CONTEST = [
  ['Simple guess', 'How often each grid position reached the podium before', 0.0678],
  ['Logistic regression', 'Gives each clue a weight. This is the model on this page', 0.0645],
  ['LightGBM', '200 small decision trees, each correcting the ones before', 0.0636],
  ['XGBoost', 'The same idea, built in another way', 0.0635],
  ['The blend', 'Logistic regression and XGBoost together. The rival for 2027', 0.0632],
] as const

/** Where a value goes on a line from low to high. Dots, unlike bars, do not need to start at zero. */
const spot = (value: number, low: number, high: number) =>
  `${Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100))}%`

function Dots({ filled, ring, low, high }: { filled: number; ring: number; low: number; high: number }) {
  return (
    <span className="line">
      <i className="dot guess" style={{ left: spot(ring, low, high) }} />
      <i className="dot model" style={{ left: spot(filled, low, high) }} />
    </span>
  )
}

function Axis({ low, high }: { low: number; high: number }) {
  return (
    <td className="axis" aria-hidden="true">
      <span>{percent(low)}</span>
      <span>{percent(high)}</span>
    </td>
  )
}

export function ModelStory({ overall, seasons, examples, learned_from, calibration }: Model) {
  const sure = calibration.at(-1)
  return (
    <section className="story" id="learning">
      <h2>Inside the machine learning</h2>
      <p>
        Nobody wrote a rule such as “pole position means 80%”. The model found out by itself, from what
        happened in earlier races.
      </p>
      <dl className="facts">
        <div>
          <dt>Examples it learned from</dt>
          <dd>{examples.toLocaleString('en-GB')}</dd>
        </div>
        <div>
          <dt>Races since 2010</dt>
          <dd>{learned_from}</dd>
        </div>
        <div>
          <dt>Races it was tested on</dt>
          <dd>{overall.races}</dd>
        </div>
      </dl>

      <h3>How it learns</h3>
      <ol className="how">
        <li>
          <strong>Look at the past.</strong> Every driver in every race is one example: what was known before
          the start, and whether they reached the podium.
        </li>
        <li>
          <strong>Weigh the clues.</strong> Training finds how much the grid, qualifying, practice and the recent
          form of the driver and team should count.
        </li>
        <li>
          <strong>Predict a race it has not seen.</strong> The clues add up to a chance. After each race it
          trains again with one more result.
        </li>
      </ol>

      <h3>Can you trust its percentages?</h3>
      <p>
        If it says 60%, that driver should reach the podium about 60% of the time. These are all its predictions
        since {seasons[0].season}, each made without seeing that race.
        {sure && sure.said - sure.happened > 0.03 && (
          <>
            {' '}
            It is a little too sure of its strongest favourites: it gave them {percent(sure.said)}, and{' '}
            {percent(sure.happened)} made it.
          </>
        )}
      </p>
      <table className="seasons">
        <caption className="sr-only">What the model said, and how often it happened</caption>
        <thead>
          <tr>
            <th scope="col">Chance</th>
            <Axis low={0} high={1} />
            <th scope="col">
              <i className="dot model" /> Said
            </th>
            <th scope="col">
              <i className="dot guess" /> Happened
            </th>
          </tr>
        </thead>
        <tbody>
          {calibration.map((group) => (
            <tr key={group.low} title={`${group.count} predictions`}>
              <th scope="row">
                {Math.round(group.low * 100)}–{percent(group.high)}
              </th>
              <td className="plot" aria-hidden="true">
                <Dots filled={group.said} ring={group.happened} low={0} high={1} />
              </td>
              <td>{percent(group.said)}</td>
              <td>{percent(group.happened)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Which algorithm is best?</h3>
      <p>
        Every approach got the same 275 races from 2014 to 2026. The error is the average squared gap between the
        chance and what happened, so lower is better.
      </p>
      <table className="contest">
        <thead>
          <tr>
            <th scope="col">Approach</th>
            <th scope="col">Error</th>
          </tr>
        </thead>
        <tbody>
          {CONTEST.map(([name, about, error]) => (
            <tr key={name}>
              <th scope="row">
                {name}
                <span className="quiet">{about}</span>
              </th>
              <td>{error.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        The last three are slightly ahead, but so close that it could be luck. That is why the blend has to prove
        itself in 2027 first. More than 50 versions were tried, also with weather and older races, and none was
        clearly better. Much of a race is decided by things nobody knows before the start.
      </p>

      <h3>Picking the podium, season by season</h3>
      <p>
        Its three favourites reached the podium <strong>{(overall.model_hit_rate * 100).toFixed(1)}%</strong> of
        the time, against {(overall.guess_hit_rate * 100).toFixed(1)}% for simply picking the first three on the
        grid. That is about level. What the model adds is a better chance for every driver.
      </p>
      <table className="seasons">
        <caption className="sr-only">Share of picks that reached the podium</caption>
        <thead>
          <tr>
            <th scope="col">Season</th>
            <Axis low={0.5} high={0.8} />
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
                <Dots filled={row.model_hit_rate} ring={row.guess_hit_rate} low={0.5} high={0.8} />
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
