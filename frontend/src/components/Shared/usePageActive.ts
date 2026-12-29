import { useLayoutEffect, useRef } from 'react'

// A successful request may finish after the visitor has left the form.
export function usePageActive() {
  const active = useRef(false)
  useLayoutEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  return active
}
