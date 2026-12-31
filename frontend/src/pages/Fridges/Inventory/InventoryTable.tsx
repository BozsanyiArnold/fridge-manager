import { Button, IconButton, Tooltip } from '@mui/material'
import { Clock, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useLocalDay } from '../useLocalDay'
import { expiryWarning } from '../expiry'
import type { Item } from '../types'

export default function InventoryTable({
  fridgeName,
  items,
  pending,
  onEdit,
  onRemove,
}: {
  fridgeName: string
  items: Item[]
  pending: boolean
  onEdit: (item: Item) => void
  onRemove: (id: string) => Promise<void>
}) {
  const today = useLocalDay()
  const [removing, setRemoving] = useState('')
  return (
    <div className="panel inventory">
      <table aria-label={fridgeName + ' inventory'}>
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
              today,
            )
            return (
              <Tooltip
                key={item.id}
                title={message}
                placement="top"
                describeChild
              >
                <tr data-expiry={status} tabIndex={message ? 0 : undefined}>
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
                      <Clock size={17} className="soon" aria-hidden="true" />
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
                          onClick={() => onRemove(item.id)}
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
                          onClick={() => onEdit(item)}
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
  )
}
