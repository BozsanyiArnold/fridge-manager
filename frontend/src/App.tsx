import { useState, type FormEvent } from 'react'
import { Alert, Button, IconButton, TextField, ThemeProvider, createTheme } from '@mui/material'
import { ArrowRight, Eye, EyeOff, Refrigerator as Fridge, Leaf, Clock3, Users } from 'lucide-react'

const theme = createTheme({
  typography: { fontFamily: 'inherit', button: { textTransform: 'none', fontWeight: 800, fontSize: 17 } },
  palette: { primary: { main: '#c83e25' } },
  shape: { borderRadius: 16 },
})

function Registration() {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [short, setShort] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const email = form.querySelector<HTMLInputElement>('input[name=email]')!.value.trim().toLowerCase()
    const passwordInput = form.querySelector<HTMLInputElement>('input[name=password]')!
    const password = passwordInput.value
    setError('')
    if (Array.from(password).length < 15 || Array.from(password).length > 128) {
      setShort(true)
      passwordInput.focus()
      return
    }
    setPending(true)
    try {
      const response = await fetch('/api/auth/registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (response.status === 201) {
        form.reset()
        setDone(true)
      } else if (response.status === 409) {
        setError('This email is already registered.')
      } else if (response.status === 429) {
        setError('Too many attempts. Please try again later.')
      } else if (response.status === 400) {
        setError('Check your email and try a less common password.')
      } else {
        setError('Registration is unavailable. Please try again later.')
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  return <section>
    <a href="/">← Back to home</a>
    {done ? <h1 role="status">Account created!</h1> : <>
      <h1>Create an account</h1>
      <form onSubmit={submit}>
        <TextField required label="Email" name="email" type="email" autoComplete="email" />
        <TextField required label="Password" name="password" autoComplete="new-password"
          type={visible ? 'text' : 'password'} error={short} onChange={() => setShort(false)}
          helperText="Use 15–128 characters."
          slotProps={{ input: { endAdornment:
            <IconButton aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff /> : <Eye />}
            </IconButton> } }} />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" disabled={pending}>{pending ? 'Creating account…' : 'Create account'}</Button>
      </form>
    </>}
  </section>
}

export default function App() {
  const registering = location.pathname === '/register'
  return <ThemeProvider theme={theme}>
    <header>
      <a className="brand" href="/"><Fridge size={35} strokeWidth={2.5}/>Fridge Manager</a>
      {!registering && <Button href="/register" variant="outlined">Sign up</Button>}
    </header>
    <main>
      {registering ? <Registration /> : <section>
        <h1>What’s in<br/>your <em>fridge?</em></h1>
        <p>Keep track of your groceries, know what’s expiring soon, and waste less food.</p>
        <Button href="/register" variant="contained" endIcon={<ArrowRight/>}>Sign up for free</Button>
      </section>}
      <img src="/fridge.png" alt="" />
    </main>
    <footer>
      <span><Leaf/>Track groceries</span>
      <span><Clock3/>See what expires next</span>
      <span><Users/>Share your fridge</span>
    </footer>
  </ThemeProvider>
}
