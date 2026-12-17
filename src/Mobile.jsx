import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  sendPasswordResetEmail,
} from 'firebase/auth'
import { auth } from './firebase'
import './Mobile.css'

let deferred
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e
})
window.addEventListener('appinstalled', () => {
  deferred = null
})
export function Install() {
  const [installed, mark] = useState(
    () => navigator.standalone || matchMedia('(display-mode: standalone)').matches,
  )
  const [help, set] = useState(false)
  useEffect(() => {
    const done = () => mark(true)
    window.addEventListener('appinstalled', done)
    return () => window.removeEventListener('appinstalled', done)
  }, [])
  if (installed) return null
  const ios =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  async function start() {
    if (!deferred) return set(!help)
    const prompt = deferred
    deferred = null
    try {
      await prompt.prompt()
      if ((await prompt.userChoice).outcome === 'accepted') mark(true)
    } catch {
      set(true)
    }
  }
  return (
    <div className="mobile-help">
      <button type="button" onClick={start}>
        Instalează aplicația
      </button>
      {help && (
        <p role="status">
          {ios
            ? 'Deschide pagina în Safari. Din meniul de partajare alege „Adăugați la ecranul principal”, apoi „Adăugați”.'
            : /Android/i.test(navigator.userAgent)
              ? 'Deschide linkul în Chrome. Apasă ⋮ și alege „Adaugă pe ecranul de pornire” sau „Instalează aplicația”.'
              : 'În Chrome sau Edge, caută opțiunea de instalare în bara de adrese sau în meniul browserului.'}
        </p>
      )}
    </div>
  )
}
export function Distribute() {
  const [msg, set] = useState('')
  const url = 'https://jarvis-f8677.web.app/'
  const share = 'Deschide BELACRIS în Chrome sau Safari și apasă „Instalează aplicația”. ' + url
  return (
    <details className="ops no-print">
      <summary>Distribuie aplicația · QR și WhatsApp</summary>
      <div className="share-grid">
        <img src="/instalare.png" width="172" height="172" alt="Cod QR pentru instalarea BELACRIS" />
        <div>
          <p>Scanează cu telefonul sau trimite linkul. Fiecare persoană are nevoie de propriul cont.</p>
          <p>{url}</p>
          <div className="opline">
            <a href={'https://wa.me/?text=' + encodeURIComponent(share)} target="_blank" rel="noreferrer">
              Trimite pe WhatsApp
            </a>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  set('Link copiat.')
                } catch {
                  set('Selectează linkul de mai sus și copiază-l manual.')
                }
              }}
            >
              Copiază linkul
            </button>
            <a href="/instalare.png" download="BELACRIS-QR.png">
              Descarcă QR
            </a>
          </div>
          <span role="status">{msg}</span>
        </div>
      </div>
    </details>
  )
}
export function Updates({ busy }) {
  useEffect(() => {
    const timer = setInterval(
      () =>
        navigator.serviceWorker
          ?.getRegistration()
          .then((r) => r?.update())
          .catch(() => {}),
      3600000,
    )
    return () => clearInterval(timer)
  }, [])
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW()
  return ready ? (
    <aside className="ops no-print" role="status">
      Versiune nouă disponibilă. Salvează formularele înainte de reîncărcare.{' '}
      <button disabled={busy} onClick={() => updateServiceWorker(true)}>
        Actualizează
      </button>
    </aside>
  ) : null
}
export function Recover({ login }) {
  const [msg, set] = useState(''),
    [sending, wait] = useState(false)
  async function recover() {
    const email = login.trim().toLowerCase()
    if (!email || !email.includes('@') || email.endsWith('@example.com'))
      return set(
        'Introdu adresa de e-mail a contului. Pentru conturile cu nume de utilizator, contactează administratorul.',
      )
    if (!confirm('Solicită un mesaj de resetare la ' + email + '?')) return
    wait(true)
    try {
      await sendPasswordResetEmail(auth, email)
      set('Dacă adresa are un cont, verifică mesajele primite și folderul Spam.')
    } catch {
      set('Solicitarea nu a putut fi procesată. Verifică adresa și încearcă mai târziu.')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="mobile-help">
      <button type="button" disabled={sending} onClick={recover}>
        Ai uitat parola?
      </button>
      <div role="status">{msg}</div>
    </div>
  )
}
export function Password({ busy }) {
  const [msg, set] = useState(''),
    [pending, wait] = useState(false)
  async function save(e) {
    e.preventDefault()
    const form = e.currentTarget,
      d = new FormData(form),
      user = auth.currentUser
    if (d.get('next') !== d.get('again')) return set('Parolele noi nu coincid.')
    if (d.get('old') === d.get('next')) return set('Alege o parolă diferită.')
    wait(true)
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, d.get('old')))
      await updatePassword(user, d.get('next'))
      form.reset()
      set('Parolă schimbată.')
    } catch {
      set('Schimbarea a eșuat. Verifică parola curentă și conexiunea.')
    } finally {
      wait(false)
    }
  }
  return (
    <details className="ops no-print password-box">
      <summary>Contul meu · Schimbă parola</summary>
      <form onSubmit={save}>
        <label>
          Parolă curentă
          <input name="old" type="password" autoComplete="current-password" required />
        </label>
        <label>
          Parolă nouă · min. 12 caractere
          <input name="next" type="password" autoComplete="new-password" required minLength={12} />
        </label>
        <label>
          Confirmă parola nouă
          <input name="again" type="password" autoComplete="new-password" required minLength={12} />
        </label>
        <button disabled={pending || busy}>Schimbă parola</button>
      </form>
      <span role="status">{msg}</span>
    </details>
  )
}
