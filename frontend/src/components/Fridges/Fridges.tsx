import { useEffect, useState } from 'react'
import { Button, Alert } from '@mui/material'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'

export default function Fridges({ startup = false }: { startup?: boolean }) {
  const [email, setEmail] = useState('')
  const [signedOut, setSignedOut] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const { state } = useLocation()

  useEffect(() => {
    let active = true
    async function restore() {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' })
        if (!active) return
        if (response.status === 401) {
          setSignedOut(true)
          return
        }
        if (!response.ok) throw new Error()
        const user = (await response.json()) as { email: string }
        if (active) setEmail(user.email)
      } catch {
        if (active)
          setError('Could not check your session. Please reload the page.')
      }
    }
    void restore()
    return () => {
      active = false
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
        state={{ cookieRejected: state?.justSignedIn }}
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
