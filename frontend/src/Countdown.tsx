import { useEffect, useState } from 'react'
import { when } from './format'

export function Countdown({ name, start }: { name: string; start: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])

  const minutes = Math.ceil((Date.parse(start) - now) / 60_000)
  const parts = [
    [Math.floor(minutes / 1440), 'days'],
    [Math.floor(minutes / 60) % 24, 'hours'],
    [minutes % 60, 'min'],
  ] as const

  return (
    <section className="next" aria-labelledby="next-race">
      <div>
        <p className="quiet">Next race</p>
        <h2 id="next-race">{name}</h2>
        <p>
          <time dateTime={start}>{when(start)}</time> your time
        </p>
      </div>
      {minutes > 0 ? (
        <p className="clock">
          {parts.map(([value, unit]) => (
            <span key={unit}>
              <b>{value}</b> {unit}
            </span>
          ))}
        </p>
      ) : (
        <p>The race has started. The result appears here once it is out.</p>
      )}
    </section>
  )
}
