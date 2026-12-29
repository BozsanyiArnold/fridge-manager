import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, Button, IconButton, TextField, Tooltip } from '@mui/material'
import { Eye, EyeOff } from 'lucide-react'

// Email format rules, in regex order. Keep the frontend and API in sync.
// - ^ and $ match the entire address. Reject "Contact: alex@example.com".
// - Before @, allow ASCII letters, digits, _, +, hyphen (\x2d) and apostrophe.
//   Accept "o'neal_2+work" and "alex-smith". Reject "alex smith" and "alex'".
// - Dots separate nonempty parts. Accept "a.b" and reject ".a", "a..b" and "a.".
// - Require exactly one @. Reject "alex@@example.com" and "alex.example.com".
// - Domain labels allow ASCII letters, digits and internal hyphens. Accept
//   "mail2.my-site.com" and reject "-site.com", "site-.com" and "my_site.com".
// - Require a dot and at least two ASCII letters at the end. Accept "example.co.uk"
//   and reject "localhost", "example.c" and "example.12".
const signupEmailPattern =
  /^(?:[a-zA-Z0-9_'+\x2d]+\.)*[a-zA-Z0-9_'+\x2d]*[a-zA-Z0-9_+\x2d]@(?:[a-zA-Z0-9](?:[a-zA-Z0-9\x2d]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/

// The previous signup validator allowed trailing hyphens in domain labels.
const loginEmailPattern =
  /^(?:[a-zA-Z0-9_'+\x2d]+\.)*[a-zA-Z0-9_'+\x2d]*[a-zA-Z0-9_+\x2d]@(?:[a-zA-Z0-9][a-zA-Z0-9\x2d]*\.)+[a-zA-Z]{2,}$/

const emailHint = 'Enter an email address such as alex@example.com.'

export type Credentials = { email: string; password: string }

export type FieldErrors = Partial<Record<keyof Credentials, string>>

type AuthFormProps = {
  submitLabel: string
  pendingLabel: string
  passwordAutocomplete: 'current-password' | 'new-password'
  initialEmail?: string
  passwordHint?: string
  passwordPattern?: RegExp
  onSubmit: (credentials: Credentials) => Promise<string | FieldErrors | void>
}

export default function AuthForm({
  submitLabel,
  pendingLabel,
  passwordAutocomplete,
  initialEmail,
  passwordHint,
  passwordPattern,
  onSubmit,
}: AuthFormProps) {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<FieldErrors>({})
  const [invalidEmail, setInvalidEmail] = useState(false)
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
    if (passwordPattern && !passwordPattern.test(password)) {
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
      <Tooltip
        arrow
        describeChild
        placement="bottom"
        open={invalidEmail}
        onClose={() => setInvalidEmail(false)}
        slotProps={{ tooltip: { sx: { fontSize: 15, padding: '8px 12px' } } }}
        title={
          <div role="alert">
            Please enter a valid email
            <small style={{ display: 'block', fontSize: 13 }}>
              Example: alex@example.com
            </small>
          </div>
        }
      >
        <TextField
          required
          label="Email"
          name="email"
          defaultValue={initialEmail}
          type={passwordAutocomplete === 'current-password' ? 'text' : 'email'}
          autoComplete="email"
          error={invalidEmail || !!fields.email}
          helperText={fields.email ?? emailHint}
          onChange={() => {
            if (fields.email) setFields({ ...fields, email: undefined })
          }}
          slotProps={{
            htmlInput: {
              readOnly: pending,
              inputMode: 'email',
              pattern:
                passwordAutocomplete === 'current-password'
                  ? loginEmailPattern.source
                  : signupEmailPattern.source,

              maxLength: 254,
              onInvalid: (event: FormEvent<HTMLInputElement>) => {
                const input = event.currentTarget
                if (
                  input.validity.typeMismatch ||
                  input.validity.patternMismatch
                ) {
                  event.preventDefault()
                  input.focus()
                  setInvalidEmail(true)
                }
              },
              onInput: () => setInvalidEmail(false),
            },
          }}
        />
      </Tooltip>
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
          htmlInput: {
            readOnly: pending,
            pattern: passwordPattern?.source,
            title: passwordHint,
            onInvalid: (event: FormEvent<HTMLInputElement>) => {
              if (event.currentTarget.validity.patternMismatch) {
                setInvalidPassword(true)
                event.currentTarget.focus()
              }
            },
          },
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
