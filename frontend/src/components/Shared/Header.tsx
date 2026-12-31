import { Link, useMatch } from 'react-router-dom'
import { Button } from '@mui/material'
import { Refrigerator as Fridge } from 'lucide-react'

export default function Header() {
  const landing = useMatch('/landing')
  const signup = useMatch('/signup')
  const login = useMatch('/login')
  return (
    <header>
      <Link
        className="brand"
        to={landing || signup || login ? '/landing' : '/dashboard'}
      >
        <Fridge size={35} strokeWidth={2.5} />
        Fridge Manager
      </Link>
      {(landing || signup || login) && (
        <Button
          component={Link}
          to={login ? '/signup' : '/login'}
          variant="outlined"
        >
          {login ? 'Sign up' : 'Sign in'}
        </Button>
      )}
    </header>
  )
}
