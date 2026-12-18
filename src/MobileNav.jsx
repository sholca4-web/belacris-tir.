import { useEffect, useState } from 'react'
import './MobileNav.css'
const icons = {
  acasa: 'M3 10 12 3l9 7v11h-7v-7h-4v7H3z',
  sofer: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
  camioane:
    'M2 17V6h12v11H8m-6 0h2m10-8h4l4 5v3h-2m-6 0h2M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  alerts: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  finance: 'M4 4v16h17M8 15v-4m5 4V5m5 10V8',
}
export function NavIcon({ name, count }) {
  return (
    <span className="nav-icon">
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icons[name]} />
      </svg>
      {count > 0 && <b aria-label={count + ' de verificat'}>{count > 99 ? '99+' : count}</b>}
    </span>
  )
}
export function AdminBar({ principal, people, select, waiting }) {
  const items = [
    ['acasa', 'Panou'],
    ['sofer', 'Foi', '.register'],
    ['alerts', 'Mesaje', '.news-center'],
    ['finance', 'Rapoarte', 'details.finance'],
  ]
  if (principal) items.push(['account', 'Conturi', '.register'])
  return (
    <nav className="mobile-admin no-print" aria-label="Navigare administrator">
      {items.map(([id, label, selector]) => (
        <button
          key={id}
          onClick={() => {
            const next = id === 'account'
            if (next !== people) select(next)
            requestAnimationFrame(() => {
              if (!selector) return window.scrollTo(0, 0)
              const target = document.querySelector(selector)
              if (target?.tagName === 'DETAILS') target.open = true
              target?.scrollIntoView({ block: 'start' })
            })
          }}
        >
          <NavIcon name={id} count={id === 'sofer' ? waiting : 0} />
          {label}
        </button>
      ))}
    </nav>
  )
}
export function Connection({ pending, failed, status }) {
  const [online, set] = useState(navigator.onLine)
  useEffect(() => {
    const change = () => set(navigator.onLine)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])
  const message = failed
    ? 'Salvare respinsă · verifică foaia'
    : !online
      ? pending
        ? 'Offline · modificările așteaptă sincronizarea'
        : 'Offline · datele disponibile pe telefon'
      : pending
        ? 'Se sincronizează foaia…'
        : status.startsWith('Date locale')
          ? 'Se verifică legătura cu serverul…'
          : ''
  return (
    <div className="connect-state no-print" role="status">
      {message}
    </div>
  )
}
