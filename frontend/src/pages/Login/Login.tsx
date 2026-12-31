import { apiFetch } from '../../api'
import { usePageActive } from '../../components/Shared/usePageActive'
import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import AuthForm, { type Credentials } from '../../components/Shared/AuthForm'

export default function Login({
  createdEmail,
  clearEmail,
}: {
  createdEmail: string
  clearEmail: () => void
}) {
  const [initialEmail] = useState(createdEmail)
  const { state } = useLocation()
  useEffect(() => {
    if (createdEmail) clearEmail()
  }, [createdEmail, clearEmail])
  const navigate = useNavigate()
  const active = usePageActive()

  async function login(credentials: Credentials) {
    const response = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    if (!active.current) return
    if (response.status === 200) {
      void navigate('/dashboard', {
        replace: true,
        state: { justSignedIn: true },
      })
      return
    }
    if (response.status === 401) return 'Incorrect email or password.'
    if (response.status === 429)
      return 'Too many attempts. Please try again later.'
    return 'Sign-in is unavailable. Please try again later.'
  }

  return (
    <section>
      <Link to="/landing">← Back to home</Link>
      <h1>Sign in</h1>
      {state?.cookieRejected && (
        <p role="alert">
          Your session could not be restored. Allow cookies and sign in again.
        </p>
      )}
      {initialEmail && (
        <p role="status">Account created. Sign in to continue.</p>
      )}
      <AuthForm
        submitLabel="Sign in"
        pendingLabel="Signing in…"
        passwordAutocomplete="current-password"
        initialEmail={initialEmail}
        onSubmit={login}
      />
      <p>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </section>
  )
}
