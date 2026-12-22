import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './app.css'
import App from './App.tsx'
import { ConfirmHost } from './components/ConfirmDialog.tsx'
import { configured } from './lib/data.ts'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? <App /> : <p className="loading">Supabase isn’t connected. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then start the app again.</p>}
    <ConfirmHost />
  </StrictMode>,
)
