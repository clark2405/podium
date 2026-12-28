// Team colours, only used as a small stripe next to the name. F1DB does not have them.
const TEAMS: Record<string, [name: string, color: string]> = {
  alpine: ['Alpine', '#0093cc'],
  'aston-martin': ['Aston Martin', '#229971'],
  audi: ['Audi', '#d5001c'],
  cadillac: ['Cadillac', '#8c8f94'],
  ferrari: ['Ferrari', '#e8002d'],
  haas: ['Haas', '#a7abaf'],
  mclaren: ['McLaren', '#ff8000'],
  mercedes: ['Mercedes', '#27d9c0'],
  'racing-bulls': ['Racing Bulls', '#6692ff'],
  'red-bull': ['Red Bull', '#3671c6'],
  williams: ['Williams', '#1868db'],
}

export function team(id: string) {
  const [name, color] = TEAMS[id] ?? [
    id.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' '),
    'currentColor',
  ]
  return { name, color }
}
