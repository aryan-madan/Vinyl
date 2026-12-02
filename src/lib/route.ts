import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'

export function here() {
  return window.location.pathname.replace(/\/+$/, '') || '/'
}

export function usePath() {
  const [path, setpath] = useState(here)
  useEffect(() => {
    const sync = () => setpath(here())
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  return path
}

export function go(event: MouseEvent<HTMLAnchorElement>, path: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  if (here() === path) return
  window.history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
