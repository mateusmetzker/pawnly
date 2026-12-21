import './lib/csp'
import './styles/index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { loadProgressContent } from './lib/content'
import { startPwa } from './lib/pwa'
import { currentOwner, subscribeSession } from './lib/session'
import { startSettings } from './lib/settings'
import { store } from './lib/store'
import { syncEngine } from './lib/sync'

// A ordem do boot: tema antes do primeiro desenho; PWA antes do React, para não
// perder o `beforeinstallprompt`; o banco do dono da sessão; o conteúdo que o
// snapshot usa; e o sync. Cada peça é de um slice e mantém a função chamada aqui.
startSettings()
startPwa()

store.start()
void store.open(currentOwner())
subscribeSession(() => void store.open(currentOwner()))

void loadProgressContent()
window.addEventListener('online', () => void loadProgressContent(true))

syncEngine.start()

const root = document.getElementById('root')
if (!root) throw new Error('#root não existe em index.html')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
