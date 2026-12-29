import { useState, type FormEvent } from 'react'
import { Alert, Button, IconButton, TextField } from '@mui/material'
import { Eye, EyeOff } from 'lucide-react'

export type Credentials = { email: string; password: string }

type AuthFormProps = {
  submitLabel: string
  pendingLabel: string
  passwordAutocomplete: 'current-password' | 'new-password'
  passwordHint?: string
  validatePassword?: (password: string) => boolean
  onSubmit: (credentials: Credentials) => Promise<string | void>
}

export default function AuthForm({
  submitLabel,
  pendingLabel,
  passwordAutocomplete,
  passwordHint,
  validatePassword,
  onSubmit,
}: AuthFormProps) {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [invalidPassword, setInvalidPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const email = form
      .querySelector<HTMLInputElement>('input[name=email]')!
      .value.trim()
      .toLowerCase()
    const passwordInput = form.querySelector<HTMLInputElement>(
      'input[name=password]',
    )!
    const password = passwordInput.value
    setError('')
    if (validatePassword && !validatePassword(password)) {
      setInvalidPassword(true)
      passwordInput.focus()
      return
    }
    setPending(true)
    try {
      const message = await onSubmit({ email, password })
      if (message) setError(message)
      else form.reset()
    } catch {
      setError(
        'Could not reach the server. Check your connection and try again.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <TextField
        required
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
      />
      <TextField
        required
        label="Password"
        name="password"
        autoComplete={passwordAutocomplete}
        type={visible ? 'text' : 'password'}
        error={invalidPassword}
        onChange={() => setInvalidPassword(false)}
        helperText={passwordHint}
        slotProps={{
          input: {
            endAdornment: (
              <IconButton
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </IconButton>
            ),
          },
        }}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  )
}
