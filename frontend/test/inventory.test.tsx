import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import App from '../src/App'
import { expiryWarning } from '../src/pages/Fridges/expiry'

const fridge = {
  id: 'k',
  name: 'Kitchen',
  role: 'owner',
  owner: 'me@example.com',
  items: [],
}
const milk = {
  id: 'a',
  name: 'Milk',
  expirationDate: '2000-01-01',
  metric: { id: 'l', label: 'L' },
  amount: 1,
  categories: ['Ingredient'],
}
const send = vi.fn<typeof fetch>()
let rows: (typeof milk)[]
let fridges: object[]
let units: object[]
const path = '/api/fridges/k/items'

beforeEach(() => {
  rows = []
  units = [milk.metric]
  fridges = [fridge]
  vi.stubGlobal(
    'fetch',
    send.mockReset().mockImplementation(async (url, init) => {
      if (url === '/api/auth/me')
        return Response.json({ email: 'me@example.com' })
      if (url === '/api/fridges/k/categories')
        return Response.json(rows.length ? ['Dairy'] : [])
      if (url === '/api/metrics') return Response.json(units)
      if (url === '/api/fridges') {
        if (init?.method === 'POST') fridges = [fridge]
        return Response.json(init?.method === 'POST' ? fridge : fridges)
      }
      if (url === path || url === path + '/a') {
        if (init?.method === 'DELETE') rows = []
        if (init?.body) rows = [{ ...milk, ...JSON.parse(init.body as string) }]
        return Response.json(rows)
      }
      throw new Error('Unexpected request')
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function open(url = '/fridges/k') {
  history.replaceState(null, '', url)
  render(<App />)
}
function change(name: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
}
async function click(text: string) {
  fireEvent.click(await screen.findByText(text))
}

it('preserves an unsaved fridge name when the brand links to the current dashboard', async () => {
  open('/dashboard')
  await click('Create fridge')
  change(/^Fridge name/, 'Garage')
  const field = screen.getByLabelText(/^Fridge name/)
  fireEvent.click(within(screen.getByRole('banner')).getByRole('link'))
  await waitFor(() =>
    expect(
      send.mock.calls.filter(([url]) => url === '/api/fridges'),
    ).toHaveLength(2),
  )
  expect(screen.getByLabelText(/^Fridge name/)).toBe(field)
  expect(field).toHaveValue('Garage')
})

it('redirects a bookmark, creates a fridge after a retry and opens its empty inventory', async () => {
  fridges = []
  open('/fridges')
  await screen.findByText('Create your first fridge')
  expect(location.pathname).toBe('/dashboard')
  change(/^Fridge name/, ' Kitchen ')
  send.mockRejectedValueOnce(new Error())
  await click('Create fridge')
  expect(await screen.findByRole('alert')).toHaveTextContent(/create/)
  await click('Create fridge')
  await screen.findByText(/This fridge is empty/)
  expect(location.pathname).toBe('/fridges/k')
  expect(send).toHaveBeenCalledWith(
    '/api/fridges',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ name: 'Kitchen' }),
    }),
  )
  await click('Add item')
  await click('Cancel')
  await click('← My fridges')
  await click('Create fridge')
  await click('Cancel')
  expect(screen.queryByLabelText(/^Fridge name/)).toBeNull()
})

function date(days: number) {
  const today = new Date()
  return new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days),
  )
    .toISOString()
    .slice(0, 10)
}

it('highlights whole rows and only shows the countdown in a tooltip', async () => {
  rows = [
    milk,
    { ...milk, id: 'b', name: 'Yogurt', expirationDate: date(2) },
    { ...milk, id: 'c', name: 'Jam', expirationDate: date(5) },
  ]
  open()
  const row = await screen.findByRole('row', { name: /Yogurt/ })
  expect(row).toHaveAttribute('data-expiry', 'soon')
  expect(row).toHaveTextContent(date(2))
  expect(row).not.toHaveTextContent('Expires in')
  expect(screen.getByRole('row', { name: /Milk/ })).toHaveAttribute(
    'data-expiry',
    'expired',
  )
  expect(screen.getByRole('row', { name: /Jam/ })).toHaveAttribute(
    'data-expiry',
    'fresh',
  )
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.mouseOver(row)
  expect(await screen.findByRole('tooltip')).toHaveTextContent(
    'Expires in 2 days',
  )
  fireEvent.mouseLeave(row)
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  fireEvent.keyDown(document, { key: 'Tab' })
  act(() => row.focus())
  expect(await screen.findByRole('tooltip')).toHaveTextContent(
    'Expires in 2 days',
  )
})

it('counts local calendar days and filters owned and shared purchases', async () => {
  expect([0, 1, 4, 5].map((day) => expiryWarning(date(day)).message)).toEqual([
    'Expires today',
    'Expires in 1 day',
    'Expires in 4 days',
    '',
  ])
  fridges = [
    { ...fridge, items: [milk] },
    {
      ...fridge,
      id: 'b',
      name: 'Office',
      role: 'member',
      items: [
        { ...milk, id: 'b', name: 'Apple', expirationDate: date(4) },
        { ...milk, id: 'c', expirationDate: date(5) },
      ],
    },
  ]
  open('/dashboard')
  await screen.findByText('Office')
  expect(screen.getByText('Member')).toBeInTheDocument()
  await click('Use soon')
  expect(screen.getByText(/Apple · Office/)).toBeInTheDocument()
  await click('Use soon')
  expect(screen.queryByText(/Apple · Office/)).toBeNull()
  await click('Expired')
  expect(screen.getByText(/Milk · Kitchen/)).toBeInTheDocument()
  await click('Expired')
  await click('Kitchen')
  await screen.findByText(/This fridge is empty/)
  expect(send.mock.calls.filter(([url]) => url === path)).toHaveLength(1)
  expect(send).toHaveBeenCalledWith(
    '/api/auth/me',
    expect.objectContaining({ headers: { 'X-User-Activity': '1' } }),
  )
})

it('aligns supplies with their own quantity, unit, date and actions', async () => {
  rows = [
    milk,
    {
      ...milk,
      id: 'b',
      name: 'Cream',
      amount: 0.25,
      metric: { id: 'g', label: 'kg' },
      expirationDate: '2099-01-01',
    },
  ]
  open()
  const table = await screen.findByRole('table', { name: 'Kitchen inventory' })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent),
  ).toEqual([
    'Name',
    'Amount',
    'Metric',
    'Expiration date',
    'Categories',
    'Operations',
  ])
  const row = within(table).getByRole('row', { name: /Cream/ })
  expect(within(row).getByRole('rowheader')).toHaveTextContent('Cream')
  const cells = within(row).getAllByRole('cell')
  expect(cells[0]).toHaveTextContent('0.25')
  expect(cells[1]).toHaveTextContent('kg')
  expect(cells[2]).toHaveTextContent('2099-01-01')
  expect(cells[3]).toHaveTextContent('Ingredient')
  expect(
    within(cells[4]).getByRole('button', { name: 'Remove Cream' }),
  ).toBeVisible()
  fireEvent.click(within(cells[4]).getByRole('button', { name: 'Edit Cream' }))
  expect(screen.getByLabelText(/^Name/)).toHaveValue('Cream')
  expect(screen.getByLabelText(/^Amount/)).toHaveValue(0.25)
})

it('adds a batch, retries a failed save, edits it and confirms removal', async () => {
  open()
  await click('Add item')
  change(/^Name/, 'Milk')
  await click('L')
  change(/^Amount/, '0.5')
  const picker = screen.getByRole('combobox', { name: 'Categories' })
  fireEvent.focus(picker)
  fireEvent.mouseDown(picker)
  await click('Consumable')
  fireEvent.change(picker, { target: { value: ' Dairy ' } })
  fireEvent.keyDown(picker, { key: 'ArrowDown' })
  await click(/Add .*Dairy/)
  fireEvent.keyDown(picker, { key: 'Escape' })
  expect(screen.getByText('Dairy')).toBeVisible()
  fireEvent.focus(window)
  await waitFor(() =>
    expect(send.mock.calls.filter(([url]) => url === path)).toHaveLength(2),
  )
  expect(screen.getByRole('combobox', { name: 'Categories' })).toBe(picker)
  expect(screen.getByText('Dairy')).toBeVisible()
  expect(screen.getByLabelText(/^Amount/)).toHaveValue(0.5)
  change(/^Expiration/, '2000-01-01')
  send.mockResolvedValueOnce(new Response(null, { status: 400 }))
  await click('Save item')
  await screen.findByRole('alert')
  expect(screen.getByLabelText(/^Amount/)).toHaveValue(0.5)
  await click('Save item')
  const expiredRow = await screen.findByRole('row', { name: /Milk/ })
  expect(expiredRow).not.toHaveTextContent('Expired')
  expect(expiredRow).toHaveAttribute('tabindex', '0')
  fireEvent.mouseOver(expiredRow)
  expect(await screen.findByRole('tooltip')).toHaveTextContent(
    'Expired — do not consume',
  )
  fireEvent.mouseLeave(expiredRow)
  expect(send).toHaveBeenCalledWith(
    path,
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        name: 'Milk',
        amount: 0.5,
        categories: ['Ingredient', 'Consumable', 'Dairy'],
        expirationDate: '2000-01-01',
        metricId: 'l',
      }),
    }),
  )
  fireEvent.click(await screen.findByRole('button', { name: /^Edit / }))
  change(/^Name/, 'Cream')
  change(/^Amount/, '2')
  await click('Save item')
  await screen.findByText('Cream')
  expect(send).toHaveBeenCalledWith(
    path + '/a',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Cream',
        amount: 2,
        categories: ['Ingredient', 'Consumable', 'Dairy'],
        expirationDate: '2000-01-01',
      }),
    }),
  )
  fireEvent.click(await screen.findByRole('button', { name: /^Remove / }))
  await click('Cancel')
  fireEvent.click(await screen.findByRole('button', { name: /^Remove / }))
  send.mockRejectedValueOnce(new Error())
  await click('Confirm removal')
  await screen.findByRole('alert')
  await click('Confirm removal')
  await screen.findByText(/This fridge is empty/)
  expect(send).toHaveBeenCalledWith(
    path + '/a',
    expect.objectContaining({ method: 'DELETE' }),
  )
})

it('creates a personal unit only on save and allows replacing a removed unit', async () => {
  units = []
  open()
  await click('Add item')
  change(/^Name/, 'Milk')
  change(/^Choose/, ' bottle ')
  await click('Add as new · bottle')
  change(/^Amount/, '1')
  change(/^Expiration/, '2099-01-01')
  await click('Save item')
  await screen.findByText('Milk')
  expect(rows[0]).toMatchObject({ newMetricLabel: 'bottle' })
  rows = [
    { ...milk, metric: { ...milk.metric, id: 'old', deletedAt: '2026-01-01' } },
  ]
  units = [milk.metric]
  fireEvent.focus(window)
  await screen.findByText('2000-01-01')
  fireEvent.click(await screen.findByRole('button', { name: /^Edit / }))
  await click('L (Removed)')
  await click('L')
  await click('Save item')
  await waitFor(() => expect(rows[0]).toMatchObject({ metricId: 'l' }))
})

it('reuses custom categories and requires a selection after clearing the defaults', async () => {
  rows = [{ ...milk, categories: ['Ingredient', 'Consumable'] }]
  open()
  await screen.findByText(/Ingredient, Consumable/)
  fireEvent.click(await screen.findByRole('button', { name: /^Edit / }))
  const picker = screen.getByRole('combobox', { name: 'Categories' })
  fireEvent.keyDown(picker, { key: 'Backspace' })
  fireEvent.keyDown(picker, { key: 'Backspace' })
  expect(screen.getByText('Save item')).toBeDisabled()
  fireEvent.focus(picker)
  fireEvent.change(picker, { target: { value: 'dAiRy' } })
  await click('Dairy')
  fireEvent.keyDown(picker, { key: 'Escape' })
  await click('Save item')
  await screen.findByText('Milk')
  expect(rows[0].categories).toEqual(['Dairy'])
})

it('does not request supplies for an inaccessible fridge', async () => {
  open('/fridges/other')
  await screen.findByText(/fridge is unavailable/)
  expect(send).toHaveBeenCalledTimes(2)
})

it('shows load failures and returns to login when a write loses its session', async () => {
  open()
  await screen.findByText(/This fridge is empty/)
  send
    .mockResolvedValueOnce(Response.json({ email: 'me@example.com' }))
    .mockResolvedValueOnce(Response.json([fridge]))
    .mockRejectedValueOnce(new Error())
  fireEvent.focus(window)
  await screen.findByText(/Could not load/)
  fireEvent.focus(window)
  await click('Add item')
  change(/^Name/, 'Milk')
  await click('L')
  change(/^Amount/, '1')
  change(/^Expiration/, '2099-01-01')
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
  await click('Save item')
  await screen.findByLabelText(/^Email/)
  expect(location.pathname).toBe('/login')
})

it.each([401, 503])('handles a failed fridge listing (%s)', async (status) => {
  send
    .mockResolvedValueOnce(Response.json({ email: 'me@example.com' }))
    .mockResolvedValueOnce(new Response(null, { status }))
  open('/dashboard')
  if (status === 401) await screen.findByLabelText(/^Email/)
  else await screen.findByRole('alert')
  expect(location.pathname).toBe(status === 401 ? '/login' : '/dashboard')
})
