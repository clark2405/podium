export const UNREACHABLE = import.meta.env.PROD
  ? 'The page could not load its data. Try again in a moment.'
  : 'The backend cannot be reached. Start it first, then reload this page.'

// Online there is no backend: the answers are files, saved when the page was built.
const address = (name: string) =>
  import.meta.env.PROD ? `${import.meta.env.BASE_URL}api/${name}.json` : `/api/${name}`

export async function load<T>(name: string): Promise<T> {
  const response = await fetch(address(name))
  if (response.ok) return response.json()
  const body = await response.json().catch(() => null)
  throw new Error(typeof body?.detail === 'string' ? body.detail : UNREACHABLE)
}
