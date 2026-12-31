import { Autocomplete, Button, TextField, Alert, Chip } from '@mui/material'
import { useState, type FormEvent } from 'react'
import type { Metric, Item } from './inventoryApi'

export default function ItemForm({
  item,
  metrics,
  options,
  onSave,
  cancel,
}: {
  item?: Item
  metrics: Metric[]
  options: string[]
  onSave: (fields: object) => Promise<void>
  cancel: () => void
}) {
  const [categories, setCategories] = useState(
    item?.categories ?? ['Ingredient'],
  )
  const labels = [
    ...new Set(['Ingredient', 'Consumable', ...options, ...categories]),
  ]
  const [label, setLabel] = useState(item?.metric.label ?? '')
  const [selected, setSelected] = useState(item?.metric.id)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const unit = label.trim()
  const matches = (value: string) => value.toLowerCase() === unit.toLowerCase()
  const saved = metrics.find((m) => matches(m.label))
  const keep = item && selected === item.metric.id
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !unit || !categories.length) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    try {
      await onSave({
        name: (form.get('name') as string).trim(),
        amount: Number(form.get('amount')),
        categories,
        expirationDate: form.get('expirationDate'),
        ...(!keep &&
          (saved ? { metricId: saved.id } : { newMetricLabel: unit })),
      })
    } catch {
      setPending(false)
      setError('Could not save this item. Check the fields and try again.')
    }
  }
  return (
    <form className="panel" onSubmit={save}>
      <h2>{item ? 'Edit item' : 'Add item'}</h2>
      <TextField
        label="Name"
        name="name"
        required
        defaultValue={item?.name}
        slotProps={{ htmlInput: { maxLength: 100, pattern: '.*\\S.*' } }}
      />
      <TextField
        label="Choose / add new metric"
        value={label}
        required
        onChange={(event) => {
          setSelected(undefined)
          setLabel(event.target.value)
        }}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
      <div className="units">
        {item?.metric.deletedAt && (
          <Chip
            label={item.metric.label + ' (Removed)'}
            onClick={() => {
              setSelected(item.metric.id)
              setLabel(item.metric.label)
            }}
          />
        )}
        {metrics
          .filter((m) => m.label.toLowerCase().includes(unit.toLowerCase()))
          .map((m) => (
            <Chip
              key={m.id}
              color={
                selected === m.id || (!selected && saved === m)
                  ? 'secondary'
                  : 'default'
              }
              label={m.label}
              onClick={() => {
                setSelected(m.id)
                setLabel(m.label)
              }}
            />
          ))}
        {unit && !saved && !keep && (
          <Chip label={'Add as new · ' + unit} onClick={() => setLabel(unit)} />
        )}
      </div>
      <TextField
        label="Amount"
        name="amount"
        type="number"
        required
        defaultValue={item?.amount}
        slotProps={{
          htmlInput: { step: '0.001', min: '0.001', max: '999999999999.999' },
        }}
      />
      <Autocomplete
        multiple
        disableCloseOnSelect
        disablePortal
        selectOnFocus
        clearOnBlur
        options={labels}
        value={categories}
        onChange={(_, values) => setCategories(values)}
        getOptionDisabled={(option) =>
          categories.length >= 20 && !categories.includes(option)
        }
        filterOptions={(choices, { inputValue }) => {
          const typed = inputValue.trim()
          const query = typed.toLowerCase()
          const filtered = choices.filter((choice) =>
            choice.toLowerCase().includes(query),
          )
          if (
            typed &&
            typed.length <= 50 &&
            !choices.some((choice) => choice.toLowerCase() === query)
          )
            filtered.push(typed)
          return filtered
        }}
        renderOption={(props, option, { selected: checked }) => {
          const { key, ...rest } = props
          return (
            <li key={key} {...rest}>
              {labels.includes(option)
                ? (checked ? '✓ ' : '') + option
                : 'Add “' + option + '”'}
            </li>
          )
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Categories"
            error={!categories.length}
            helperText={
              !categories.length
                ? 'Choose at least one category.'
                : 'Choose up to 20, or type a new category and select Add.'
            }
          />
        )}
      />
      <TextField
        label="Expiration date"
        type="date"
        name="expirationDate"
        required
        defaultValue={item?.expirationDate}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <div className="bar">
        <Button type="submit" disabled={!unit || !categories.length || pending}>
          Save item
        </Button>
        <Button className="plain" disabled={pending} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
