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
  // Teams from earlier seasons, for the game.
  'alfa-romeo': ['Alfa Romeo', '#a50f2d'],
  alphatauri: ['AlphaTauri', '#4e7c9b'],
  'force-india': ['Force India', '#f596c8'],
  'kick-sauber': ['Kick Sauber', '#52e252'],
  'racing-point': ['Racing Point', '#f596c8'],
  rb: ['RB', '#6692ff'],
  renault: ['Renault', '#e6c700'],
  sauber: ['Sauber', '#52a9e2'],
  'toro-rosso': ['Toro Rosso', '#469bff'],
}

export function team(id: string) {
  const [name, color] = TEAMS[id] ?? [
    id.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' '),
    'currentColor',
  ]
  return { name, color }
}
