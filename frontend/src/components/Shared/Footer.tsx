import { Leaf, Clock3, Users } from 'lucide-react'

export default function Footer() {
  return (
    <footer>
      <span>
        <Leaf />
        Track groceries
      </span>
      <span>
        <Clock3 />
        See what expires next
      </span>
      <span>
        <Users />
        Share your fridge
      </span>
    </footer>
  )
}
