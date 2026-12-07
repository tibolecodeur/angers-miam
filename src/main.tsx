import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { S, loadData, storage } from './store'
import { applyTheme } from './map'
import { startCoach } from './ui/Coach'

applyTheme()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
loadData().catch(() => {}) // la liste s'affiche dès que les données arrivent, sans attendre la carte
if (!storage.get('am.coached')) setTimeout(() => { if (!S.coach) startCoach() }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 3600)
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {})
