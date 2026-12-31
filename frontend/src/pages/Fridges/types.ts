export type Metric = { id: string; label: string; deletedAt?: string | null }
export type Summary = { id: string; name: string; expirationDate: string }
export type Item = Summary & {
  amount: number
  categories: string[]
  metric: Metric
}
export type Fridge = {
  id: string
  name: string
  owner: string
  role: 'owner' | 'member'
  items: Summary[]
}
