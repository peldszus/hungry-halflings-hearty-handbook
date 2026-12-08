function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`)
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function formatDateRange(startIso: string, endIso: string): string {
  const start = dateFormatter.format(parseIsoDate(startIso))
  if (startIso === endIso) return start
  const end = dateFormatter.format(parseIsoDate(endIso))
  return `${start} – ${end}`
}
