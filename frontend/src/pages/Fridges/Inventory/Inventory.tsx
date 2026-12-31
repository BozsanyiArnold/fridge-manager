import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { Alert, Button } from '@mui/material'
import { Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useInventoryApi } from '../useInventoryApi'
import { useFridgeContext } from '../useFridgeSession'
import type { Metric, Item } from '../types'
import InventoryTable from './InventoryTable'
import ItemForm from './ItemForm'
import './Inventory.css'

// Reuse unchanged lists so a passive refresh leaves the open editor alone.
function unchanged<T>(previous: T[], next: T[]) {
  return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
}

export default function Inventory() {
  const { fridgeId } = useParams()
  const { fridges, inventory } = useFridgeContext()
  const fridge = fridges.find((entry) => entry.id === fridgeId)
  const path = `/api/fridges/${fridge?.id}/items` as const
  const inventoryApi = useInventoryApi()
  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [metrics, setMetrics] = useState<Metric[]>([])
  const [editor, setEditor] = useState<Item | null>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const request = useRef(0)

  const reload = useCallback(() => {
    if (!fridge) return
    const current = ++request.current
    void Promise.all([
      inventoryApi<Item[]>(path),
      inventoryApi<Metric[]>('/api/metrics'),
      inventoryApi<string[]>(`/api/fridges/${fridge.id}/categories`),
    ])
      .then(([rows, units, labels]) => {
        if (current !== request.current) return
        setError('')
        setItems((previous) => unchanged(previous, rows))
        setMetrics((previous) => unchanged(previous, units))
        setCategories((previous) => unchanged(previous, labels))
        setReady(true)
      })
      .catch(() => {
        if (current === request.current) {
          setReady(false)
          setError('Could not load supplies. Please reload the page.')
        }
      })
  }, [fridge, path, inventoryApi])

  useImperativeHandle(inventory, () => ({ reload }), [reload])
  useEffect(() => {
    reload()
    const invalidate = () => {
      request.current++
    }
    return invalidate
  }, [reload])

  async function save(fields: object) {
    if (editor) await inventoryApi(`${path}/${editor.id}`, 'PATCH', fields)
    else await inventoryApi(path, 'POST', fields)
    setEditor(undefined)
    setReady(false)
    reload()
  }
  async function remove(id: string) {
    setPending(true)
    setError('')
    try {
      await inventoryApi(`${path}/${id}`, 'DELETE')
      request.current++
      setItems((rows) => rows.filter((item) => item.id !== id))
    } catch {
      setError('Could not remove the item. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Link to="/dashboard">← My fridges</Link>
      {!fridge ? (
        <Alert severity="warning">This fridge is unavailable.</Alert>
      ) : (
        <>
          <div className="bar">
            <h1>{fridge.name}</h1>
            {ready && editor === undefined && (
              <Button startIcon={<Plus />} onClick={() => setEditor(null)}>
                Add item
              </Button>
            )}
          </div>
          {error && <Alert severity="error">{error}</Alert>}
          {!ready && !error && <p role="status">Loading supplies…</p>}
          {editor !== undefined && (
            <div hidden={!ready}>
              <ItemForm
                item={editor ?? undefined}
                metrics={metrics}
                options={categories}
                onSave={save}
                cancel={() => setEditor(undefined)}
              />
            </div>
          )}
          {ready && editor === undefined && (
            <>
              {!items.length && <p>This fridge is empty.</p>}
              {items.length > 0 && (
                <InventoryTable
                  fridgeName={fridge.name}
                  items={items}
                  pending={pending}
                  onEdit={setEditor}
                  onRemove={remove}
                />
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
