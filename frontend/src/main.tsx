import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/components.css'
import './styles/room.css'
import './styles/controls.css'
import './styles/scenes.css'
import './styles/routines.css'
import './styles/climate.css'
import './styles/assistant.css'
import './styles/music.css'
import './styles/forms.css'
import './styles/customize.css'
import './styles/settings.css'
import './styles/screens.css'
import './styles/power.css'
import { App } from './app/App'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
