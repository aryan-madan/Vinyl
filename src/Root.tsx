import App from './App'
import { Wrapped } from './Wrapped'
import { usePath } from './lib/route'

export function Root() {
  const path = usePath()
  return path === '/wrapped' ? <Wrapped /> : <App />
}
