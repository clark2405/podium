import { useEffect, useState } from 'react'

type Backend = 'checking' | 'running' | 'unreachable'

const TEXT: Record<Backend, string> = {
  checking: 'Looking for the backend…',
  running: 'The backend is running.',
  unreachable: 'The backend cannot be reached. Start it first, then reload this page.',
}

export function App() {
  const [backend, setBackend] = useState<Backend>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((response) => setBackend(response.ok ? 'running' : 'unreachable'))
      .catch(() => setBackend('unreachable'))
  }, [])

  return (
    <main>
      <h1>Podium</h1>
      <p>Each driver's chance of a top-three finish, locked in before the race starts.</p>
      <p role="status">{TEXT[backend]}</p>
    </main>
  )
}
