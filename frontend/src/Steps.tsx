import { chanceText } from './format'
import { team } from './teams'

type Favourite = { driver_id: string; name: string; team_id: string; chance: number; podium?: boolean }

export function Steps({ drivers, finished = false }: { drivers: Favourite[]; finished?: boolean }) {
  return (
    <ol className="steps" aria-label="The three drivers most likely to reach the podium">
      {drivers.map((driver, index) => (
        <li key={index} className={`step step-${index + 1}`}>
          <span className="step-name">{driver.name}</span>
          <span className="quiet">{team(driver.team_id).name}</span>
          <span className="block">
            <b>{chanceText(driver.chance)}</b>
            {finished && <span>{driver.podium ? '✓ Podium' : '✗ No podium'}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
