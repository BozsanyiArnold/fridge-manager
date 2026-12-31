import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageActive } from '../Shared/usePageActive'
import { apiFetch } from '../../api'

export type Metric = { id: string; label: string; deletedAt?: string | null }
export type Summary = { id: string; name: string; expirationDate: string }
export type Item = Summary & {
  amount: number
  categories: string[]
  metric: Metric
}
export type Fridge = {
  id: string
  name: string
  owner: string
  role: 'owner' | 'member'
  items: Summary[]
}

export function useInventoryApi() {
  const navigate = useNavigate()
  const active = usePageActive()
  return useCallback(
    async function request<T>(
      path: `/api/${string}`,
      method = 'GET',
      body?: object,
    ) {
      const response = await apiFetch(
        path,
        method === 'GET'
          ? { cache: 'no-store' }
          : {
              method,
              headers: {
                'Content-Type': 'application/json',
                'X-User-Activity': '1',
              },
              body: JSON.stringify(body),
            },
      )
      if (response.status === 401 && active.current)
        void navigate('/login', { replace: true })
      if (!response.ok) throw new Error('Inventory request failed')
      return (await response.json()) as T
    },
    [active, navigate],
  )
}

// Compare calendar days, including across daylight-saving changes.
export function daysLeft(date: string) {
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return (Date.parse(date) - today) / 86400000
}

export function expiryWarning(date: string) {
  const days = daysLeft(date)
  if (days < 0)
    return { status: 'expired', message: 'Expired — do not consume' }
  if (days > 4) return { status: 'fresh', message: '' }
  const message =
    days === 0
      ? 'Expires today'
      : `Expires in ${days} ${days === 1 ? 'day' : 'days'}`
  return { status: 'soon', message }
}
