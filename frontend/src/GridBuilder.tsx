import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { DriverDetails } from './DriverDetails'
import { chanceText } from './format'
import { chanceAt, move, type Entry, type Playground } from './playground'
import { Steps } from './Steps'
import { team } from './teams'

const EDGE = 90 // Pixels from the top or bottom of the screen where dragging starts to scroll.

// The open driver is in the address, so the back button closes it and it can be shared.
const driverInAddress = () => location.hash.match(/^#driver\/(.+)$/)?.[1]

function shuffle(drivers: Entry[]) {
  const mixed = [...drivers]
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[mixed[i], mixed[j]] = [mixed[j], mixed[i]]
  }
  return mixed
}

export function GridBuilder(model: Playground) {
  const [order, setOrder] = useState(model.drivers)
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const [said, setSaid] = useState('')
  const [copied, setCopied] = useState('')
  const [openId, setOpenId] = useState(driverInAddress)
  const list = useRef<HTMLOListElement>(null)

  // While dragging, only the look of the list changes. Moving the row itself would end the touch.
  const shown = drag ? move(order, drag.from, drag.to) : order
  const rows = shown.map((driver, index) => ({
    ...driver,
    place: index + 1,
    chance: chanceAt(index + 1, driver, model),
  }))
  const byId = new Map(rows.map((row) => [row.driver_id, row]))
  const favourites = [...rows].sort((a, b) => b.chance - a.chance).slice(0, 3)

  useEffect(() => {
    const follow = () => setOpenId(driverInAddress())
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  function closeDriver() {
    history.replaceState(null, '', location.pathname + location.search)
    setOpenId(undefined)
  }

  const openRow = openId ? byId.get(openId) : undefined

  function startDrag(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (event.button !== 0 || drag) return
    const { pointerId } = event
    let y = event.clientY
    let to = from
    let frame = 0
    const follow = () => {
      if (y < EDGE) window.scrollBy(0, -10)
      if (y > window.innerHeight - EDGE) window.scrollBy(0, 10)
      const box = list.current!.getBoundingClientRect()
      const next = Math.floor(((y - box.top) / box.height) * order.length)
      const inside = Math.min(order.length - 1, Math.max(0, next))
      if (inside !== to) {
        to = inside
        setDrag({ from, to })
      }
      frame = requestAnimationFrame(follow)
    }
    const track = (moved: globalThis.PointerEvent) => {
      if (moved.pointerId === pointerId) y = moved.clientY
    }
    const stop = (ended: globalThis.PointerEvent) => {
      if (ended.pointerId !== pointerId) return
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      if (ended.type === 'pointerup') place(from, to)
      setDrag(null)
    }
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    setDrag({ from, to })
    frame = requestAnimationFrame(follow)
  }

  function place(from: number, to: number) {
    if (to < 0 || to >= order.length || to === from) return
    setOrder(move(order, from, to))
    const chance = chanceText(chanceAt(to + 1, order[from], model))
    setSaid(`${order[from].name} starts in place ${to + 1}, podium chance ${chance}`)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(order.map(({ code }) => code).join(' '))
      setCopied('Copied')
    } catch {
      setCopied('Copying was not allowed')
    }
    setTimeout(() => setCopied(''), 2500)
  }

  function onKey(event: KeyboardEvent, from: number) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    place(from, from + step)
  }

  return (
    <section id="build">
      <h2>Build your own grid</h2>
      <p>
        Who starts where at the {model.name}? Drag the drivers by the handle, and the model works out
        everyone's podium chance as you go. Tap a name to see what is behind it.
      </p>
      <Steps drivers={favourites} />
      <p className="buttons">
        <button type="button" onClick={() => setOrder(shuffle(order))}>
          Shuffle
        </button>
        <button type="button" onClick={() => setOrder(model.drivers)}>
          Latest grid
        </button>
        <button type="button" onClick={copy} aria-live="polite">
          {copied || 'Copy'}
        </button>
      </p>
      <ol className="grid" ref={list}>
        {order.map((driver, index) => {
          const row = byId.get(driver.driver_id)!
          const { name, color } = team(driver.team_id)
          return (
            <li
              key={driver.driver_id}
              className={drag?.from === index ? 'row dragged' : 'row'}
              style={{ order: row.place, '--team': color } as CSSProperties}
            >
              <span className="place">{row.place}</span>
              <span className="who">
                <a className="driver" href={`#driver/${driver.driver_id}`}>
                  {driver.name}
                </a>{' '}
                <span className="quiet">{name}</span>
              </span>
              <span className="chance">
                <span className="track" aria-hidden="true">
                  <span style={{ width: `${row.chance * 100}%` }} />
                </span>
                <span className="value">{chanceText(row.chance)}</span>
              </span>
              <button
                type="button"
                className="handle"
                aria-label={`Move ${driver.name}, now in place ${row.place}. Use the up and down arrow keys.`}
                onPointerDown={(event) => startDrag(event, index)}
                onKeyDown={(event) => onKey(event, index)}
              >
                <span aria-hidden="true">≡</span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status">
        {said}
      </p>
      <p className="quiet">
        This uses the real model with each driver's and team's latest form. It assumes qualifying and practice
        went in the same order as your grid.
      </p>
      {openRow && (
        <DriverDetails key={openRow.driver_id} driver={openRow} place={openRow.place} model={model} onClose={closeDriver} />
      )}
    </section>
  )
}
