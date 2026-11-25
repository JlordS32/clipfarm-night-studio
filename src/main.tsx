import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reloadForStaleBuild } from './shared/stale-build'

window.addEventListener('vite:preloadError', (event) => {
  const storage = (() => { try { return window.sessionStorage } catch { return undefined } })()
  if (reloadForStaleBuild(storage, () => window.location.reload())) event.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
