import { Link, useMatch } from 'react-router-dom'
import { Button } from '@mui/material'
import { Refrigerator as Fridge } from 'lucide-react'

export default function Header() {
  const registering = useMatch('/signup')
  return (
    <header>
      <Link className="brand" to="/landing">
        <Fridge size={35} strokeWidth={2.5} />
        Fridge Manager
      </Link>
      {!registering && (
        <Button component={Link} to="/signup" variant="outlined">
          Sign up
        </Button>
      )}
    </header>
  )
}
