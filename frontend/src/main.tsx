import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/dropdown-tokens.css'
import './styles/ampra-toast.css'
import './styles/ui-motion.css'
import './styles/ballooning-entrance.css'
import './styles/wbs-motion.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { preloadDashboardBg } from './lib/dashboardBg'
import { initNativeDatePickerClickOutsideGuard } from './lib/nativeDatePicker'
import { initNumberInputWheelGuard } from './lib/numberInputWheelGuard'
import { installAttachmentLinkHandler } from './lib/openAttachmentWindow'

preloadDashboardBg()
initNativeDatePickerClickOutsideGuard()
initNumberInputWheelGuard()
installAttachmentLinkHandler()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
