import { Link } from 'react-router-dom'
import { useState } from 'react'
import AuthForm, { type Credentials } from '../Shared/AuthForm'

function validPassword(password: string) {
  const length = Array.from(password).length
  return length >= 15 && length <= 128
}

export default function Signup() {
  const [done, setDone] = useState(false)

  async function register(credentials: Credentials) {
    const response = await fetch('/api/auth/registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    if (response.status === 201) {
      setDone(true)
    } else if (response.status === 409) {
      return 'This email is already registered.'
    } else if (response.status === 429) {
      return 'Too many attempts. Please try again later.'
    } else if (response.status === 400) {
      return 'Check your email and try a less common password.'
    } else {
      return 'Registration is unavailable. Please try again later.'
    }
  }

  return (
    <section>
      <Link to="/landing">← Back to home</Link>
      {done ? (
        <h1 role="status">Account created!</h1>
      ) : (
        <>
          <h1>Create an account</h1>
          <AuthForm
            submitLabel="Create account"
            pendingLabel="Creating account…"
            passwordAutocomplete="new-password"
            passwordHint="Use 15–128 characters."
            validatePassword={validPassword}
            onSubmit={register}
          />
        </>
      )}
    </section>
  )
}
