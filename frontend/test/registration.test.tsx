import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
import Login from '../src/components/Login/Login'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Signup from '../src/components/Signup/Signup'
import AuthForm from '../src/components/Shared/AuthForm'
import App from '../src/App'

const send = vi.fn<typeof fetch>()
beforeEach(() => {
  history.replaceState(null, '', '/signup')
  vi.stubGlobal('fetch', send.mockReset())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('mounts the landing page with links to signup and login', async () => {
  history.replaceState(null, '', '/')
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  await import('../src/main')
  expect(await screen.findByRole('heading')).toHaveTextContent(
    'What’s inyour fridge?',
  )
  const links = screen.getAllByRole('link', { name: /sign up/i })
  expect(links).toHaveLength(1)
  for (const link of links) expect(link).toHaveAttribute('href', '/signup')
  expect(location.pathname).toBe('/landing')
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/login',
  )
  expect(send).not.toHaveBeenCalled()
  root.remove()
})

it.each(['/register', '/unknown/nested'])(
  'redirects %s to the landing page',
  async (path) => {
    history.replaceState(null, '', path)
    render(<App />)
    await screen.findByRole('heading', { name: /fridge/i })
    expect(location.pathname).toBe('/landing')
  },
)

it('navigates between pages without reloading the header', async () => {
  history.replaceState(null, '', '/landing')
  render(<App />)
  const header = screen.getByRole('banner')
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('link', { name: 'Sign up for free' }),
  )
  await screen.findByRole('heading', { name: 'Create an account' })
  expect(location.pathname).toBe('/signup')
  expect(screen.queryByRole('link', { name: 'Sign up' })).toBeNull()
  await user.click(screen.getByText(/Back to home/))
  await screen.findByRole('heading', { name: /fridge/i })
  expect(location.pathname).toBe('/landing')
  expect(screen.getByRole('banner')).toBe(header)
})

function SignupFlow() {
  const [email, setEmail] = useState('')
  return (
    <Routes>
      <Route path="/signup" element={<Signup onCreated={setEmail} />} />
      <Route
        path="/login"
        element={<Login createdEmail={email} clearEmail={() => setEmail('')} />}
      />
    </Routes>
  )
}

function fill(password = ' A secret phrase1! ') {
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <SignupFlow />
    </MemoryRouter>,
  )
  const input = screen.getByLabelText(/^Password/)
  fireEvent.change(screen.getByLabelText(/^Email/), {
    target: { value: 'Alex@Example.com' },
  })
  fireEvent.change(input, { target: { value: password } })
  return input
}

it('toggles visibility without submitting or changing the password', async () => {
  const input = fill()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Show password' }))
  expect(input).toHaveAttribute('type', 'text')
  await user.click(screen.getByRole('button', { name: 'Hide password' }))
  expect(input).toHaveAttribute('type', 'password')
  expect(input).toHaveValue(' A secret phrase1! ')
  expect(send).not.toHaveBeenCalled()
})

it.each([14, 129])(
  'rejects %i Unicode characters and clears the error after editing',
  (length) => {
    const input = fill('Aa1!' + '🍏'.repeat(length - 4))
    fireEvent.click(screen.getByText('Create account'))
    expect(input).toHaveFocus()
    expect(input).toBeInvalid()
    expect(send).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'Aa1!' + '🍏'.repeat(11) } })
    expect(input).toBeValid()
  },
)

it('submits once, normalizes email, preserves password and removes the form on creation', async () => {
  const pending = Promise.withResolvers<Response>()
  send.mockReturnValueOnce(pending.promise)
  const input = fill()
  fireEvent.click(screen.getByText('Create account'))
  expect(screen.getByText(/Creating account/)).toBeDisabled()
  fireEvent.submit(input.closest('form')!)
  expect(send).toHaveBeenCalledTimes(1)
  expect(send).toHaveBeenCalledWith('/api/auth/registration', {
    credentials: 'include',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alex@example.com',
      password: ' A secret phrase1! ',
    }),
  })
  pending.resolve(new Response(null, { status: 201 }))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Account created. Sign in to continue.',
  )
  expect(screen.getByLabelText(/^Email/)).toHaveValue('alex@example.com')
  expect(screen.getByLabelText(/^Password/)).toHaveValue('')
  expect(input).not.toBeInTheDocument()
})

it.each([
  [400, 'less common password'],
  [409, 'already registered'],
  [429, 'Too many attempts'],
  [503, 'unavailable'],
  [0, 'Check your connection'],
] as const)('explains failure %i and allows retry', async (status, message) => {
  if (status) send.mockResolvedValueOnce(new Response(null, { status }))
  else send.mockRejectedValueOnce(new TypeError('offline'))
  fill()
  fireEvent.click(screen.getByText('Create account'))
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(screen.getByText('Create account')).toBeEnabled()
  send.mockResolvedValueOnce(new Response(null, { status: 201 }))
  fireEvent.click(screen.getByText('Create account'))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Account created. Sign in to continue.',
  )
  expect(screen.queryByRole('alert')).toBeNull()
})

it('supports login credentials without imposing signup password rules', async () => {
  const login = vi.fn().mockResolvedValue('Invalid credentials')
  render(
    <AuthForm
      submitLabel="Sign in"
      pendingLabel="Signing in"
      passwordAutocomplete="current-password"
      onSubmit={login}
    />,
  )
  const password = screen.getByLabelText(/^Password/)
  expect(password).toHaveAttribute('autocomplete', 'current-password')
  fireEvent.change(screen.getByLabelText(/^Email/), {
    target: { value: 'alex@example.com' },
  })
  fireEvent.change(password, { target: { value: 'short' } })
  fireEvent.click(screen.getByText('Sign in'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Invalid credentials',
  )
  expect(login).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'short',
  })
  expect(send).not.toHaveBeenCalled()
})

it.each(['Retry-After', 'Retry-After-email'])(
  'shows the delay from %s',
  async (header) => {
    send.mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { [header]: '37' } }),
    )
    fill()
    fireEvent.click(screen.getByText('Create account'))
    expect(await screen.findByRole('alert')).toHaveTextContent('37 seconds')
  },
)

it.each([true, false])(
  'focuses and describes the first rejected input (email invalid=%s)',
  async (emailInvalid) => {
    const fields = {
      email: emailInvalid ? 'Invalid address' : undefined,
      password: 'Choose another password',
    }
    send.mockResolvedValueOnce(Response.json({ fields }, { status: 400 }))
    const password = fill()
    const email = screen.getByLabelText(/^Email/)
    fireEvent.click(screen.getByText('Create account'))
    await screen.findByText(fields.password)
    expect(emailInvalid ? email : password).toHaveFocus()
    expect(password).toHaveAccessibleDescription(fields.password)
    if (emailInvalid) expect(email).toHaveAccessibleDescription(fields.email)
    fireEvent.change(password, { target: { value: 'A different password1!' } })
    expect(password).toBeValid()
  },
)

it.each([
  'lowercase only 1!',
  'UPPERCASE ONLY 1!',
  'No digits at all!',
  'Only letters and 123',
])('blocks signup with a missing password category: %s', (password) => {
  const input = fill(password)
  fireEvent.click(screen.getByText('Create account'))
  expect(input).toBeInvalid()
  expect(input).toHaveFocus()
  expect(send).not.toHaveBeenCalled()
})

it.each([
  'invalid',
  'alex@localhost',
  'alex..smith@example.com',
  'alex@example-.com',
])('blocks malformed address %s before submitting credentials', (value) => {
  fill()
  const email = screen.getByLabelText(/^Email/)
  fireEvent.change(email, { target: { value } })
  fireEvent.click(screen.getByText('Create account'))
  expect(email).toBeInvalid()
  expect(send).not.toHaveBeenCalled()
  expect(email).toHaveFocus()
  const tooltip = screen.getByRole('tooltip')
  expect(tooltip).toHaveTextContent('Please enter a valid email')
  expect(screen.getByText('Example: alex@example.com')).toHaveStyle({
    display: 'block',
    fontSize: '13px',
  })
  fireEvent.input(email, { target: { value: 'alex@example.com' } })
  expect(email).toBeValid()
})
