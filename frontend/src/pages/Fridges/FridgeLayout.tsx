import { Button, Alert } from '@mui/material'
import { Navigate, Outlet } from 'react-router-dom'
import { useFridgeSession } from './useFridgeSession'
import './FridgeLayout.css'

export default function FridgeLayout() {
  const { email, signedOut, error, pending, logout, cookieRejected, context } =
    useFridgeSession()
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
          <Outlet context={context} />
        </div>
      )}
    </section>
  )
}
