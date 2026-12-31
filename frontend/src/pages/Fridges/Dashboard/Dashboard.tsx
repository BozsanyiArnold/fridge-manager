import { Button, Alert, TextField } from '@mui/material'
import {
  ArrowRight,
  Plus,
  Clock,
  TriangleAlert,
  Refrigerator,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageActive } from '../../../components/Shared/usePageActive'
import type { Fridge, Summary } from '../types'
import { useLocalDay } from '../useLocalDay'
import { expiryStatus } from '../expiry'
import { useInventoryApi } from '../useInventoryApi'
import { useFridgeContext } from '../useFridgeSession'
import './Dashboard.css'

// Classify a batch once so the cards and the filter results always agree.
function summarize(fridges: Fridge[], today: number) {
  const soon: (Summary & { fridge: Fridge })[] = []
  const expired: (Summary & { fridge: Fridge })[] = []
  const cards = fridges.map((fridge) => {
    const counts = { soon: 0, expired: 0 }
    for (const item of fridge.items) {
      const status = expiryStatus(item.expirationDate, today)
      if (status === 'fresh') continue
      counts[status]++
      const matches = status === 'soon' ? soon : expired
      matches.push({ ...item, fridge })
    }
    return { fridge, counts }
  })
  return { cards, soon, expired }
}

export default function Dashboard() {
  const { fridges } = useFridgeContext()
  const inventoryApi = useInventoryApi()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'' | 'soon' | 'expired'>('')
  const navigate = useNavigate()
  const active = usePageActive()
  const today = useLocalDay()
  const { cards, soon, expired } = summarize(fridges, today)
  const matches = filter === 'soon' ? soon : expired

  async function create(event: FormEvent) {
    event.preventDefault()
    if (pending || !name.trim()) return
    setPending(true)
    setError('')
    try {
      const fridge = await inventoryApi<Fridge>('/api/fridges', 'POST', {
        name: name.trim(),
      })
      if (active.current) void navigate('/fridges/' + fridge.id)
    } catch {
      setError('Could not create the fridge. Please try again.')
      setPending(false)
    }
  }

  return (
    <>
      <div className="bar">
        <h1>My fridges</h1>
        {!creating && fridges.length > 0 && (
          <Button onClick={() => setCreating(true)} startIcon={<Plus />}>
            Create fridge
          </Button>
        )}
      </div>
      {fridges.length > 0 && (
        <>
          <div className="totals">
            <button
              className="soon"
              aria-pressed={filter === 'soon'}
              onClick={() => setFilter(filter === 'soon' ? '' : 'soon')}
            >
              <Clock />
              Use soon <b>{soon.length}</b>
            </button>
            <button
              className="expired"
              aria-pressed={filter === 'expired'}
              onClick={() => setFilter(filter === 'expired' ? '' : 'expired')}
            >
              <TriangleAlert />
              Expired <b>{expired.length}</b>
            </button>
          </div>
          {filter && (
            <div className="matches">
              {matches.map((item) => (
                <Link
                  state={{ openedFridge: true }}
                  className="bar"
                  key={item.id}
                  to={'/fridges/' + item.fridge.id}
                >
                  {item.name} · {item.fridge.name} · {item.expirationDate}
                </Link>
              ))}
              {!matches.length && 'No matching items.'}
            </div>
          )}
        </>
      )}
      {(creating || !fridges.length) && (
        <div className="panel welcome">
          {!fridges.length && <img src="/fridge.png" alt="" />}
          <form onSubmit={create}>
            <h2>
              {fridges.length ? 'New fridge' : 'Create your first fridge'}
            </h2>
            <TextField
              label="Fridge name"
              placeholder="Kitchen"
              required
              value={name}
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            {error && <Alert severity="error">{error}</Alert>}
            <div className="bar">
              <Button type="submit" disabled={pending || !name.trim()}>
                Create fridge
              </Button>
              {creating && (
                <Button
                  className="plain"
                  disabled={pending}
                  onClick={() => setCreating(false)}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </div>
      )}
      <div className="cards">
        {cards.map(({ fridge, counts: { soon, expired } }) => {
          return (
            <Link
              state={{ openedFridge: true }}
              key={fridge.id}
              className="panel fridge"
              to={'/fridges/' + fridge.id}
            >
              <div className="bar">
                <Refrigerator size={32} />
                {fridge.role === 'owner' ? 'Owner' : 'Member'}
                <ArrowRight />
              </div>
              <h2>{fridge.name}</h2>
              <div>Owned by {fridge.owner}</div>
              <div className="stats">
                <strong>
                  {fridge.items.length}{' '}
                  {fridge.items.length === 1 ? 'item' : 'items'}
                </strong>
                <b className="soon">{soon} use soon</b>
                <b className="expired">{expired} expired</b>
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}
