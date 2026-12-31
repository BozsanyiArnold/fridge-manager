import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import App from '../src/App'

const send = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.stubGlobal('fetch', send.mockReset())
  history.replaceState(null, '', '/login')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function submit() {
  fireEvent.change(await screen.findByLabelText(/^Email/), {
    target: { value: 'Alex@Example.com' },
  })
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: ' My long test phrase1! ' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('signs in with exact credentials, loads the account without renewal and signs out', async () => {
  send
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  render(<App />)
  await submit()
  expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
  expect(location.pathname).toBe('/dashboard')
  expect(send).toHaveBeenNthCalledWith(1, '/api/auth/login', {
    credentials: 'include',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alex@example.com',
      password: ' My long test phrase1! ',
    }),
  })
  expect(send).toHaveBeenNthCalledWith(2, '/api/auth/me', {
    cache: 'no-store',
    credentials: 'include',
  })
  fireEvent.click(screen.getByText('Sign out'))
  await screen.findByRole('heading', { name: /fridge/i })
  expect(location.pathname).toBe('/landing')
  expect(send).toHaveBeenLastCalledWith('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  })
})

it.each([
  [401, 'Incorrect email or password'],
  [429, 'Too many attempts'],
  [503, 'unavailable'],
] as const)('handles login error %i', async (status, message) => {
  send.mockResolvedValueOnce(new Response(null, { status }))
  render(<App />)
  await submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(location.pathname).toBe('/login')
})

it('takes an expired session to sign-in', async () => {
  history.replaceState(null, '', '/dashboard')
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
  render(<App />)
  await screen.findByLabelText(/^Email/)
  expect(location.pathname).toBe('/login')
})

it('restores a visitor on /dashboard and allows retrying logout after a failure', async () => {
  history.replaceState(null, '', '/dashboard')
  send
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
  render(<App />)
  await screen.findByText('alex@example.com')
  expect(location.pathname).toBe('/dashboard')
  send.mockRejectedValueOnce(new TypeError())
  fireEvent.click(screen.getByText('Sign out'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not sign out',
  )
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
  fireEvent.click(screen.getByText('Sign out'))
  await screen.findByRole('heading', { name: /fridge/i })
  expect(location.pathname).toBe('/landing')
})

it('shows a session outage without redirecting to login', async () => {
  history.replaceState(null, '', '/dashboard')
  send.mockResolvedValueOnce(new Response(null, { status: 503 }))
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not check your session',
  )
  expect(location.pathname).toBe('/dashboard')
})

it('explains a rejected session cookie after a successful credential check', async () => {
  send
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
  render(<App />)
  await submit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Allow cookies')
})

it('forgets the signup email and confirmation when leaving login', async () => {
  history.replaceState(null, '', '/signup')
  send.mockResolvedValueOnce(new Response(null, { status: 201 }))
  render(<App />)
  fireEvent.change(await screen.findByLabelText(/^Email/), {
    target: { value: 'alex@example.com' },
  })
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: ' My long test phrase1! ' },
  })
  fireEvent.click(screen.getByText('Create account'))
  await screen.findByText(/Account created/)
  fireEvent.click(screen.getByText(/Back to home/))
  fireEvent.click(await screen.findByRole('link', { name: 'Sign in' }))
  expect(await screen.findByLabelText(/^Email/)).toHaveValue('')
  expect(screen.queryByText(/Account created/)).toBeNull()
})

it('prevents a second login request while the first is pending', async () => {
  const pending = Promise.withResolvers<Response>()
  send.mockReturnValueOnce(pending.promise)
  render(<App />)
  await submit()
  const button = screen.getByRole('button', { name: 'Signing in…' })
  expect(button).toBeDisabled()
  fireEvent.submit(button.closest('form')!)
  expect(send).toHaveBeenCalledTimes(1)
  pending.resolve(new Response(null, { status: 401 }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Incorrect email or password',
  )
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
})

it('allows a manual retry after a network failure without resending automatically', async () => {
  send.mockRejectedValueOnce(new TypeError('offline'))
  render(<App />)
  await submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Check your connection',
  )
  expect(send).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText(/^Email/)).toHaveValue('Alex@Example.com')
  send
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(Response.json({ email: 'alex@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
  expect(location.pathname).toBe('/dashboard')
  expect(send).toHaveBeenCalledTimes(4)
})

it('blocks invalid login email before sending a password', async () => {
  render(<App />)
  const email = await screen.findByLabelText(/^Email/)
  fireEvent.change(email, { target: { value: 'alex@localhost' } })
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: 'short' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(email).toHaveFocus()
  expect(screen.getByRole('tooltip')).toHaveTextContent(
    'Example: alex@example.com',
  )
  expect(send).not.toHaveBeenCalled()
})

it('allows a previously registered address with a trailing domain hyphen to reach login', async () => {
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
  render(<App />)
  fireEvent.change(await screen.findByLabelText(/^Email/), {
    target: { value: 'Alex@Example-.com' },
  })
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: 'legacy' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Incorrect email or password',
  )
  expect(send).toHaveBeenCalledWith(
    '/api/auth/login',
    expect.objectContaining({
      body: JSON.stringify({ email: 'alex@example-.com', password: 'legacy' }),
    }),
  )
})

it('checks the live session on focus without renewing and keeps the dashboard visible until expiry is confirmed', async () => {
  history.replaceState(null, '', '/dashboard')
  const pending = Promise.withResolvers<Response>()
  send
    .mockResolvedValueOnce(Response.json({ email: 'first@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
    .mockReturnValueOnce(pending.promise)
  render(<App />)
  await screen.findByText('first@example.com')
  const heading = screen.getByText('My fridges')
  fireEvent.focus(window)
  expect(screen.getByText('Sign out')).toBeVisible()
  expect(screen.getByText('My fridges')).toBe(heading)
  expect(heading).toBeVisible()
  expect(screen.queryByText(/Checking your session/)).toBeNull()
  expect(send).toHaveBeenLastCalledWith('/api/auth/me', {
    cache: 'no-store',
    credentials: 'include',
  })
  pending.resolve(new Response(null, { status: 401 }))
  await screen.findByLabelText(/^Email/)
  expect(location.pathname).toBe('/login')
})

it('ignores a late session response after a newer account replaces it', async () => {
  history.replaceState(null, '', '/dashboard')
  const stale = Promise.withResolvers<Response>()
  send
    .mockResolvedValueOnce(Response.json({ email: 'first@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
    .mockReturnValueOnce(stale.promise)
    .mockResolvedValueOnce(Response.json({ email: 'second@example.com' }))
    .mockResolvedValueOnce(Response.json([]))
  render(<App />)
  await screen.findByText('first@example.com')
  fireEvent.focus(window)
  fireEvent(document, new Event('visibilitychange'))
  await screen.findByText('second@example.com')
  await act(async () => {
    stale.resolve(new Response(null, { status: 401 }))
    await stale.promise
  })
  expect(screen.getByText('second@example.com')).toBeInTheDocument()
  expect(send).toHaveBeenCalledTimes(5)
})

it.each(['/login', '/signup'])(
  'respects navigation away from a pending %s',
  async (path) => {
    history.replaceState(null, '', path)
    const pending = Promise.withResolvers<Response>()
    send.mockReturnValueOnce(pending.promise)
    render(<App />)
    fireEvent.change(await screen.findByLabelText(/^Email/), {
      target: { value: 'alex@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: ' My long test phrase1! ' },
    })
    fireEvent.click(
      screen.getByRole('button', {
        name: path === '/login' ? 'Sign in' : 'Create account',
      }),
    )
    expect(send).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText(/Back to home/))
    await screen.findByRole('heading', { name: /fridge/i })
    await act(async () => {
      pending.resolve(
        new Response(null, { status: path === '/login' ? 200 : 201 }),
      )
      await pending.promise
    })
    expect(location.pathname).toBe('/landing')
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(await screen.findByLabelText(/^Email/)).toHaveValue('')
    expect(screen.queryByText(/Account created/)).toBeNull()
  },
)
