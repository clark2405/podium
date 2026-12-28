export const when = (time: string) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })

export const percent = (share: number) => `${Math.round(share * 100)}%`

export const chanceText = (chance: number) => (chance < 0.01 ? '<1%' : percent(chance))
