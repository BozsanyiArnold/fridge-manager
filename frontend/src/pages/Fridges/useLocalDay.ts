import { useSyncExternalStore } from 'react'
import { localDay } from './expiry'

function subscribe(onChange: () => void) {
  let timer: number
  function schedule() {
    // The next local midnight can be 23 or 25 hours away on DST transitions.
    const now = new Date()
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    )
    timer = window.setTimeout(refresh, midnight.getTime() - now.getTime())
  }
  function refresh() {
    window.clearTimeout(timer)
    schedule()
    onChange()
  }
  schedule()
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('focus', refresh)
  }
}

export function useLocalDay() {
  return useSyncExternalStore(subscribe, localDay)
}
