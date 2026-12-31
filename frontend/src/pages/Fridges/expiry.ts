// Compare calendar days, including across daylight-saving changes.
function daysLeft(date: string) {
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return (Date.parse(date) - today) / 86400000
}

function statusForDays(days: number) {
  if (days < 0) return 'expired'
  if (days <= 4) return 'soon'
  return 'fresh'
}

export function expiryStatus(date: string) {
  return statusForDays(daysLeft(date))
}

export function expiryWarning(date: string) {
  const days = daysLeft(date)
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
