export const when = (time: string) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })

export const percent = (share: number) => `${Math.round(share * 100)}%`

export const chanceText = (chance: number) => (chance < 0.01 ? '<1%' : percent(chance))

const OUTCOMES: Record<string, string> = {
  DNF: 'Did not finish',
  DNS: 'Did not start',
  DNQ: 'Did not qualify',
  DNP: 'Did not take part',
  DSQ: 'Disqualified',
  EX: 'Excluded',
  NC: 'Not classified',
}

export const outcomeText = (outcome: string) => OUTCOMES[outcome] ?? outcome
