import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import '@/app/design-system.css'
import '@/app/app-overrides.css'

const storedTheme = localStorage.getItem('od-theme')
document.documentElement.dataset.theme =
  storedTheme === 'dark' ? 'dark' : 'light'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Élément #root introuvable.')
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
