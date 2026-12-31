import Dashboard from './Dashboard'
import Inventory, { type InventoryHandle } from './Inventory'
import type { Fridge } from './inventoryApi'
import { apiFetch } from '../../api'
import { useRef, useEffect, useState } from 'react'
import { Button, Alert } from '@mui/material'
import {
  useNavigationType,
  useParams,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom'

export default function Fridges() {
  const { fridgeId } = useParams()
  const [fridges, setFridges] = useState<Fridge[]>([])
  const account = useRef('')
  const inventory = useRef<InventoryHandle>(null)
  const lastListing = useRef('')
  const { state, key } = useLocation()
  const navigation = useNavigationType()
  const lastAction = useRef('')
  const [email, setEmail] = useState('')
  const [signedOut, setSignedOut] = useState(false)
  const [cookieRejected, setCookieRejected] = useState(!!state?.justSignedIn)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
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
          lastListing.current = ''
          setEmail('')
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
        if (listing && lastListing.current === listing) {
          // A quantity or unit may change without changing the dashboard.
          inventory.current?.reload()
          return
        }
        const rows = JSON.parse(listing) as Fridge[]
        lastListing.current = listing
        setFridges(rows)
        setEmail(user.email)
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
  }, [fridgeId, key, navigation, state])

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

  if (signedOut)
    return <Navigate to="/login" state={{ cookieRejected }} replace />
  return (
    <section className="account">
      {error && <Alert severity="error">{error}</Alert>}
      {!email && !error && <p role="status">Checking your session…</p>}
      {email && (
        <div key={email}>
          <div className="bar identity">
            <strong>{email}</strong>
            <Button disabled={pending} onClick={logout}>
              Sign out
            </Button>
          </div>
          {fridgeId ? (
            <Inventory
              ref={inventory}
              key={fridgeId}
              fridge={fridges.find((f) => f.id === fridgeId)}
            />
          ) : (
            <Dashboard fridges={fridges} />
          )}
        </div>
      )}
    </section>
  )
}
