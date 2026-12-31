// Compare calendar days, including across daylight-saving changes.
export function localDay() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

function daysLeft(date: string, today: number) {
  return (Date.parse(date) - today) / 86400000
}

function statusForDays(days: number) {
  if (days < 0) return 'expired'
  if (days <= 4) return 'soon'
  return 'fresh'
}

export function expiryStatus(date: string, today: number) {
  return statusForDays(daysLeft(date, today))
}

export function expiryWarning(date: string, today = localDay()) {
  const days = daysLeft(date, today)
  const status = statusForDays(days)
  if (status === 'expired')
    return { status, message: 'Expired — do not consume' }
  if (status === 'fresh') return { status, message: '' }
  const message =
    days === 0
      ? 'Expires today'
      : `Expires in ${days} ${days === 1 ? 'day' : 'days'}`
  return { status, message }
}
