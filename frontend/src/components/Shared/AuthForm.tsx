import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, Button, IconButton, TextField } from '@mui/material'
import { Eye, EyeOff } from 'lucide-react'

export type Credentials = { email: string; password: string }

export type FieldErrors = Partial<Record<keyof Credentials, string>>

type AuthFormProps = {
  submitLabel: string
  pendingLabel: string
  passwordAutocomplete: 'current-password' | 'new-password'
  initialEmail?: string
  passwordHint?: string
  validatePassword?: (password: string) => boolean
  onSubmit: (credentials: Credentials) => Promise<string | FieldErrors | void>
}

export default function AuthForm({
  submitLabel,
  pendingLabel,
  passwordAutocomplete,
  initialEmail,
  passwordHint,
  validatePassword,
  onSubmit,
}: AuthFormProps) {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<FieldErrors>({})
  const [invalidPassword, setInvalidPassword] = useState(false)

  const focusTarget = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    focusTarget.current?.focus()
    focusTarget.current = null
  }, [fields])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const emailInput =
      form.querySelector<HTMLInputElement>('input[name=email]')!
    const email = emailInput.value.trim().toLowerCase()
    const passwordInput = form.querySelector<HTMLInputElement>(
      'input[name=password]',
    )!
    const password = passwordInput.value
    setError('')
    setFields({})
    if (validatePassword && !validatePassword(password)) {
      setInvalidPassword(true)
      passwordInput.focus()
      return
    }
    setPending(true)
    try {
      const message = await onSubmit({ email, password })
      if (typeof message === 'string') setError(message)
      else if (message) {
        focusTarget.current = message.email ? emailInput : passwordInput
        setFields(message)
      } else form.reset()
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
        defaultValue={initialEmail}
        type="email"
        autoComplete="email"
        error={!!fields.email}
        helperText={fields.email}
        onChange={() => {
          if (fields.email) setFields({ ...fields, email: undefined })
        }}
        slotProps={{ htmlInput: { readOnly: pending } }}
      />
      <TextField
        required
        label="Password"
        name="password"
        autoComplete={passwordAutocomplete}
        type={visible ? 'text' : 'password'}
        error={invalidPassword || !!fields.password}
        onChange={() => {
          setInvalidPassword(false)
          if (fields.password) setFields({ ...fields, password: undefined })
        }}
        helperText={fields.password ?? passwordHint}
        slotProps={{
          htmlInput: { readOnly: pending },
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
