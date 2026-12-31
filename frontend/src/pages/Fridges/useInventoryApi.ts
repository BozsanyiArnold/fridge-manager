import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageActive } from '../../components/Shared/usePageActive'
import { apiFetch } from '../../api'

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
