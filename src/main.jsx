import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { PwaControls } from '../packages/ui/src/pwa'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <PwaControls />
  </StrictMode>,
)
