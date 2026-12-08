import { startClockSync } from './lib/clock' // first: fixes Date before anything else runs
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Crash } from './components/Crash'
import { installErrorReporter } from './lib/errors'

installErrorReporter()
startClockSync()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash><App /></Crash>
  </StrictMode>,
)
