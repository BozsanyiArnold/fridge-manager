import { apiFetch } from '../../api'
import { useRef, useEffect, useState } from 'react'
import {
  useNavigationType,
  useOutletContext,
  useNavigate,
  useLocation,
} from 'react-router-dom'

import type { Fridge } from './types'

export function useFridgeSession() {
  const [session, setSession] = useState<{
    pathname: string
    email: string
    fridges: Fridge[]
  }>()
  const inventory = useRef<{ reload: () => void }>(null)
  const { state, key, pathname } = useLocation()
  const account = useRef('')
  const navigation = useNavigationType()
  const lastAction = useRef('')
  const [signedOut, setSignedOut] = useState(false)
  const [cookieRejected, setCookieRejected] = useState(!!state?.justSignedIn)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    // A new route needs its own membership check. Focus checks reuse this snapshot.
    let lastListing = ''
    let latest = 0
    async function restore() {
      const current = ++latest
      try {
        // A link click renews once. History restoration and tab focus are passive.
        const intentional =
          navigation === 'PUSH' &&
          state?.openedFridge &&
          lastAction.current !== key
        lastAction.current = key
        const response = await apiFetch('/api/auth/me', {
          cache: 'no-store',
          ...(intentional && { headers: { 'X-User-Activity': '1' } }),
        })
        if (current !== latest) return
        if (response.status === 401) {
          setSignedOut(true)
          return
        }
        if (!response.ok) throw new Error()
        const user = (await response.json()) as { email: string }
        if (current !== latest) return
        // Discard the previous account's view as soon as a switch is confirmed.
        if (account.current !== user.email) {
          account.current = user.email
          lastListing = ''
          setSession(undefined)
        }
        const list = await apiFetch('/api/fridges', { cache: 'no-store' })
        if (current !== latest) return
        if (list.status === 401) {
          setSignedOut(true)
          return
        }
        if (!list.ok) throw new Error()
        const listing = await list.text()
        if (current !== latest) return
        setError('')
        if (listing && lastListing === listing) {
          // A quantity or unit may change without changing the dashboard.
          inventory.current?.reload()
          return
        }
        const rows = JSON.parse(listing) as Fridge[]
        lastListing = listing
        setSession({ pathname, email: user.email, fridges: rows })
        setCookieRejected(false)
      } catch {
        if (current === latest)
          setError('Could not check your session. Please reload the page.')
      }
    }
    function onReturn() {
      if (document.visibilityState === 'visible') void restore()
    }
    void restore()
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      latest++
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [key, navigation, pathname, state])

  async function logout() {
    setPending(true)
    try {
      const response = await apiFetch('/api/auth/logout', { method: 'POST' })
      if (response.ok || response.status === 401) {
        void navigate('/landing', { replace: true })
        return
      }
      throw new Error()
    } catch {
      setError('Could not sign out. Please try again.')
      setPending(false)
    }
  }

  // Mount the selected page only once its own session and memberships are ready.
  const verified = session?.pathname === pathname ? session : undefined
  return {
    email: verified?.email,
    signedOut,
    error,
    pending,
    logout,
    cookieRejected,
    context: { fridges: verified?.fridges ?? [], inventory },
  }
}

export function useFridgeContext() {
  return useOutletContext<ReturnType<typeof useFridgeSession>['context']>()
}
