import { useEffect, useState } from 'react'
import { Button, Alert } from '@mui/material'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'

export default function Fridges({ startup = false }: { startup?: boolean }) {
  const { state } = useLocation()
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
      setEmail('')
      setError('')
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' })
        if (current !== latest) return
        if (response.status === 401) {
          setSignedOut(true)
          return
        }
        if (!response.ok) throw new Error()
        const user = (await response.json()) as { email: string }
        if (current === latest) {
          setEmail(user.email)
          setCookieRejected(false)
        }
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
  }, [])

  async function logout() {
    setPending(true)
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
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
    return (
      <Navigate
        to={startup ? '/landing' : '/login'}
        state={{ cookieRejected }}
        replace
      />
    )
  if (startup && email) return <Navigate to="/fridges" replace />
  return (
    <section className="account">
      {error && <Alert severity="error">{error}</Alert>}
      {email ? (
        <>
          <h1>My fridges</h1>
          <p>
            Signed in as <strong>{email}</strong>
          </p>
          <Button variant="contained" disabled={pending} onClick={logout}>
            Sign out
          </Button>
        </>
      ) : (
        !error && <p role="status">Checking your session…</p>
      )}
    </section>
  )
}
