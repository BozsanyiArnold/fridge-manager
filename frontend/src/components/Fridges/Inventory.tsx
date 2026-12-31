import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react'
import { Alert, Button, IconButton, Tooltip } from '@mui/material'
import { Clock, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  useInventoryApi,
  expiryWarning,
  type Metric,
  type Item,
  type Fridge,
} from './inventoryApi'
import ItemForm from './ItemForm'

// Reuse unchanged lists so a passive refresh leaves the open editor alone.
function unchanged<T>(previous: T[], next: T[]) {
  return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
}

export type InventoryHandle = { reload: () => void }

export default function Inventory({
  fridge,
  ref,
}: {
  fridge?: Fridge
  ref: Ref<InventoryHandle>
}) {
  const path = `/api/fridges/${fridge?.id}/items` as const
  const inventoryApi = useInventoryApi()
  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [metrics, setMetrics] = useState<Metric[]>([])
  const [editor, setEditor] = useState<Item | null>()
  const [removing, setRemoving] = useState('')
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

  useImperativeHandle(ref, () => ({ reload }), [reload])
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
      setRemoving('')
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
              <Button
                startIcon={<Plus />}
                onClick={() => {
                  setRemoving('')
                  setEditor(null)
                }}
              >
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
                <div className="panel inventory">
                  <table aria-label={fridge.name + ' inventory'}>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col" className="quantity">
                          Amount
                        </th>
                        <th scope="col" className="metric">
                          Metric
                        </th>
                        <th scope="col" className="expiry">
                          Expiration date
                        </th>
                        <th scope="col" className="categories">
                          Categories
                        </th>
                        <th scope="col" className="operations">
                          Operations
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const { status, message } = expiryWarning(
                          item.expirationDate,
                        )
                        return (
                          <Tooltip
                            key={item.id}
                            title={message}
                            placement="top"
                            describeChild
                          >
                            <tr
                              data-expiry={status}
                              tabIndex={message ? 0 : undefined}
                            >
                              <th scope="row">
                                <h2>{item.name}</h2>
                              </th>
                              <td className="quantity">
                                <span aria-hidden="true">Amount</span>
                                {item.amount}
                              </td>
                              <td className="metric">
                                <span aria-hidden="true">Metric</span>
                                {item.metric.label}
                              </td>
                              <td className="expiry">
                                <span aria-hidden="true">Expiration date</span>
                                <time dateTime={item.expirationDate}>
                                  {item.expirationDate}
                                </time>
                                {status === 'soon' && (
                                  <Clock
                                    size={17}
                                    className="soon"
                                    aria-hidden="true"
                                  />
                                )}
                                {status === 'expired' && (
                                  <TriangleAlert
                                    size={17}
                                    className="expired"
                                    aria-hidden="true"
                                  />
                                )}
                              </td>
                              <td className="categories">
                                <span aria-hidden="true">Categories</span>
                                {item.categories.join(', ')}
                              </td>
                              <td>
                                {removing === item.id ? (
                                  <div className="bar actions">
                                    <strong>Remove {item.name}?</strong>
                                    <Button
                                      disabled={pending}
                                      onClick={() => remove(item.id)}
                                    >
                                      Confirm removal
                                    </Button>
                                    <Button
                                      className="plain"
                                      disabled={pending}
                                      onClick={() => setRemoving('')}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="bar actions">
                                    <IconButton
                                      title="Edit"
                                      aria-label={`Edit ${item.name}`}
                                      className="edit"
                                      disabled={pending}
                                      onClick={() => {
                                        setRemoving('')
                                        setEditor(item)
                                      }}
                                    >
                                      <Pencil size={19} aria-hidden="true" />
                                    </IconButton>
                                    <IconButton
                                      title="Remove"
                                      aria-label={`Remove ${item.name}`}
                                      className="remove"
                                      disabled={pending}
                                      onClick={() => setRemoving(item.id)}
                                    >
                                      <Trash2 size={19} aria-hidden="true" />
                                    </IconButton>
                                  </div>
                                )}
                              </td>
                            </tr>
                          </Tooltip>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
