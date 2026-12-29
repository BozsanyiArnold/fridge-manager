import { afterEach, expect, it, vi } from 'vitest'
import { apiFetch } from '../src/api'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it.each(['https://api.example.com', 'https://api.example.com/'])(
  'uses the configured API origin %s with session credentials',
  async (origin) => {
    vi.stubEnv('VITE_API_BASE_URL', origin)
    const send = vi.fn().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', send)
    await apiFetch('/api/auth/me', { cache: 'no-store' })
    expect(send).toHaveBeenCalledWith('https://api.example.com/api/auth/me', {
      credentials: 'include',
      cache: 'no-store',
    })
  },
)
