import { createRoot } from 'react-dom/client'
import { useEffect } from 'react'
import { HashRouter, useLocation, useNavigate } from 'react-router-dom'
import '@fontsource-variable/inter'
import './base.css'
import App from './App'
import { useApp, type Page } from './store'
import { allowed, pages } from './routes'

function SectionHistory() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const next = pathname.slice(1) as Page
    const state = useApp.getState()
    if (next !== state.page) {
      if (allowed[state.role].includes(next)) {
        state.set({ page: next, modal: null, planId: undefined })
      } else navigate('/' + state.page, { replace: true })
    }
    document.title = pages[useApp.getState().page] + ' · AIVORA Medical'
    return useApp.subscribe((current, prev) => {
      if (current.page !== prev.page) {
        navigate('/' + current.page, { replace: !!current.tour })
      }
    })
  }, [navigate, pathname])
  return null
}
createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <SectionHistory />
    <App />
  </HashRouter>,
)
