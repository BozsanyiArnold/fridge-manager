import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  render(<App />)
  await submit()
  expect(await screen.findByText('alex@example.com')).toBeInTheDocument()
  expect(location.pathname).toBe('/fridges')
  expect(send).toHaveBeenNthCalledWith(1, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alex@example.com',
      password: ' My long test phrase1! ',
    }),
  })
  expect(send).toHaveBeenNthCalledWith(2, '/api/auth/me', { cache: 'no-store' })
  fireEvent.click(screen.getByText('Sign out'))
  await screen.findByRole('heading', { name: /fridge/i })
  expect(location.pathname).toBe('/landing')
  expect(send).toHaveBeenLastCalledWith('/api/auth/logout', { method: 'POST' })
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
  history.replaceState(null, '', '/fridges')
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
  render(<App />)
  await screen.findByLabelText(/^Email/)
  expect(location.pathname).toBe('/login')
})

it('restores a returning visitor and allows retrying logout after a failure', async () => {
  history.replaceState(null, '', '/')
  send.mockResolvedValue(Response.json({ email: 'alex@example.com' }))
  render(<App />)
  await screen.findByText('alex@example.com')
  expect(location.pathname).toBe('/fridges')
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
  history.replaceState(null, '', '/fridges')
  send.mockResolvedValueOnce(new Response(null, { status: 503 }))
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not check your session',
  )
  expect(location.pathname).toBe('/fridges')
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
