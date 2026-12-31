import { apiFetch } from '../../api'
import { usePageActive } from '../../components/Shared/usePageActive'
import { Link, useNavigate } from 'react-router-dom'
import AuthForm, {
  type Credentials,
  type FieldErrors,
} from '../../components/Shared/AuthForm'

const passwordPattern =
  /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[\p{P}\p{S}]).{15,128}$/u

export default function Signup({
  onCreated,
}: {
  onCreated: (email: string) => void
}) {
  const navigate = useNavigate()
  const active = usePageActive()

  async function register(credentials: Credentials) {
    const response = await apiFetch('/api/auth/registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    if (!active.current) return
    if (response.status === 201) {
      onCreated(credentials.email)
      void navigate('/login', { replace: true })
    } else if (response.status === 409) {
      return 'This email is already registered.'
    } else if (response.status === 429) {
      const delay =
        response.headers.get('Retry-After') ??
        response.headers.get('Retry-After-email')
      return delay && /^\d+$/.test(delay)
        ? 'Too many attempts. Try again in ' + delay + ' seconds.'
        : 'Too many attempts. Please try again later.'
    } else if (response.status === 400) {
      const body = (await response.json().catch(() => null)) as {
        fields?: FieldErrors
      } | null
      const fields = body?.fields
      if (fields?.email || fields?.password) return fields
      return 'Check your email and try a less common password.'
    } else {
      return 'Registration is unavailable. Please try again later.'
    }
  }

  return (
    <section>
      <Link to="/landing">← Back to home</Link>
      <h1>Create an account</h1>
      <AuthForm
        submitLabel="Create account"
        pendingLabel="Creating account…"
        passwordAutocomplete="new-password"
        passwordHint="Use 15–128 characters with uppercase and lowercase letters, a number, and a special character."
        passwordPattern={passwordPattern}
        onSubmit={register}
      />
      <p>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </section>
  )
}
