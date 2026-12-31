import { Link } from 'react-router-dom'
import { Button } from '@mui/material'
import { ArrowRight } from 'lucide-react'

export default function Landing() {
  return (
    <section>
      <h1>
        What’s in
        <br />
        your <em>fridge?</em>
      </h1>
      <p>
        Keep track of your groceries, know what’s expiring soon, and waste less
        food.
      </p>
      <Button
        component={Link}
        to="/signup"
        variant="contained"
        endIcon={<ArrowRight />}
      >
        Sign up for free
      </Button>
    </section>
  )
}
