import { Install, Recover, Password, Updates } from './Mobile'
import { useEffect, useState } from 'react'
import { sendEmailVerification, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  doc,
  onSnapshot,
  updateDoc,
  waitForPendingWrites,
  terminate,
  clearIndexedDbPersistence,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import App from './App'
import Soferi from './Soferi'
import './Login.css'
import './BelacrisTheme.css'
import './Operations.css'

function identificatorFirebase(text) {
  const valoare = text.trim().toLowerCase()
  // Conturile soferilor create cu scripts/creare-sofer.cjs.
  // Administratorul continua sa se conecteze cu adresa de e-mail.
  if (/^[a-z0-9_-]{3,30}$/.test(valoare)) {
    return `belacris-${valoare}@example.com`
  }
  return valoare
}

export default function Login() {
  const [busySheet, setBusySheet] = useState(false)
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('belacris.dark') === '1'
    } catch {
      return false
    }
  })
  const [user, setUser] = useState(null)
  const [profil, setProfil] = useState(null)
  const [checking, setChecking] = useState(true)
  const [sending, setSending] = useState(false)
  const [identificator, setIdentificator] = useState('')
  const [parola, setParola] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    let activ = true,
      stop = () => {}

    const unsubscribe = onAuthStateChanged(auth, async (utilizator) => {
      if (!activ) return
      stop()
      setChecking(true)
      setUser(null)
      setProfil(null)

      if (!utilizator) {
        if (activ) setChecking(false)
        return
      }

      const fail = () => {
        if (activ) {
          setProfil(null)
          setChecking(false)
          setEroare(
            'Sesiune închisă sau acces suspendat. Autentifică-te din nou ori contactează administratorul.',
          )
          signOut(auth)
        }
      }
      let recorded = false
      stop = onSnapshot(
        doc(db, 'users', utilizator.uid),
        { includeMetadataChanges: true },
        (snap) => {
          if (!activ || auth.currentUser?.uid !== utilizator.uid) return
          const date = snap.data()
          if (snap.metadata.fromCache && date?.role !== 'sofer') return
          if (!date?.active || !['principal', 'admin', 'sofer'].includes(date.role)) return fail()
          if (date.role === 'principal' && !utilizator.emailVerified) {
            stop()
            setChecking(false)
            setEroare('Verifică adresa principală de e-mail.')
            sendEmailVerification(utilizator)
              .then(() =>
                setEroare('Deschide linkul de verificare primit prin e-mail, apoi autentifică-te din nou.'),
              )
              .catch(() => setEroare('Verifică mesajele primite sau încearcă din nou mai târziu.'))
              .finally(() => signOut(auth))
            return
          }
          if (!recorded && !snap.metadata.fromCache) {
            recorded = true
            utilizator
              .getIdTokenResult?.()
              .then(({ claims }) => {
                if (claims.auth_time > (date.lastAuth || 0))
                  return updateDoc(snap.ref, { lastAuth: claims.auth_time })
              })
              .catch(() => {})
          }
          setUser(utilizator)
          setProfil(date)
          setEroare('')
          setParola('')
          setChecking(false)
        },
        fail,
      )
    })

    return () => {
      activ = false
      stop()
      unsubscribe()
    }
  }, [])

  async function conectare(event) {
    event.preventDefault()
    if (sending || checking) return
    setEroare('')
    setSending(true)

    try {
      await signInWithEmailAndPassword(auth, identificatorFirebase(identificator), parola)
    } catch (error) {
      console.error('Autentificare Firebase:', error.code)
      setEroare(
        error.code === 'auth/too-many-requests'
          ? 'Prea multe încercări. Încearcă mai târziu.'
          : error.code === 'auth/network-request-failed'
            ? 'Verifică accesul la internet.'
            : 'Verifică utilizatorul și parola sau folosește recuperarea contului.',
      )
    } finally {
      setSending(false)
    }
  }

  async function deconectare() {
    try {
      const synced = await Promise.race([
        waitForPendingWrites(db).then(
          () => true,
          () => false,
        ),
        new Promise((resolve) => setTimeout(() => resolve(false), 5000)),
      ])
      if (!synced) {
        if (
          !confirm(
            'Salvările nu sunt confirmate. Dacă ieși acum, copiile locale rămân pe dispozitiv. Continui?',
          )
        )
          return
        await signOut(auth)
        window.location.reload()
        return
      }
      await signOut(auth)
      try {
        await terminate(db)
        await clearIndexedDbPersistence(db)
      } catch {
        alert(
          'Sesiunea s-a închis, dar datele locale pot rămâne pe dispozitiv. Închide celelalte file BELACRIS înainte de a schimba contul.',
        )
      }
      window.location.reload()
      setParola('')
      setIdentificator('')
      setShowPassword(false)
    } catch (error) {
      console.error('Deconectare:', error)
      alert('Verifică sincronizarea înainte de deconectare.')
    }
  }

  if (checking) {
    return (
      <main className="belacris-loading" role="status" aria-live="polite">
        <div className="belacris-loading__spinner" aria-hidden="true" />
        <p>Se verifică autentificarea...</p>
      </main>
    )
  }

  if (user && profil) {
    return (
      <div className={dark ? 'belacris-session dark' : 'belacris-session'}>
        <div className="belacris-session__bar">
          <div className="brand">
            <img alt="" src="/favicon.svg" />
            BELACRIS <span>TIR</span>
          </div>
          <div className="belacris-session__identity">
            <span className="belacris-session__dot" aria-hidden="true" />
            <span>
              <strong>{profil.name || 'Utilizator'}</strong>
            </span>
            <span className="belacris-session__role">
              {profil.role === 'principal'
                ? 'Administrator principal'
                : profil.role === 'admin'
                  ? 'Administrator · aprobare'
                  : 'Șofer'}
            </span>
          </div>
          <button
            className="theme"
            onClick={() => {
              try {
                localStorage.setItem('belacris.dark', dark ? '0' : '1')
              } catch {}
              setDark(!dark)
            }}
          >
            {dark ? 'Mod luminos' : 'Mod întunecat'}
          </button>
          <button
            type="button"
            disabled={busySheet}
            title={busySheet ? 'Așteaptă confirmarea salvării' : undefined}
            onClick={deconectare}
            className="belacris-session__logout"
          >
            Deconectare
          </button>
        </div>
        <Updates busy={busySheet} />
        <Password key={user.uid} busy={busySheet} />
        {profil.role !== 'sofer' ? (
          <Soferi key={profil.role} principal={profil.role === 'principal'} />
        ) : (
          <App profil={profil} onBusy={setBusySheet} />
        )}
      </div>
    )
  }

  return (
    <main className="belacris-login">
      <div className="belacris-login__visual" aria-hidden="true" />
      <div className="belacris-login__accent" aria-hidden="true" />

      <section className="belacris-login__card" aria-label="Autentificare Belacris Tir">
        <div className="belacris-login__pill">
          <span className="belacris-login__pill-dot" />
          PLATFORMĂ DE TRANSPORT
        </div>
        <h1>
          BELACRIS <span>TIR</span>
        </h1>
        <p className="belacris-login__subtitle">Foi de parcurs, documente și termene.</p>

        <form onSubmit={conectare} className="belacris-login__form">
          <label htmlFor="login-utilizator">Utilizator sau e-mail</label>
          <input
            id="login-utilizator"
            type="text"
            required
            autoComplete="username"
            spellCheck="false"
            autoCapitalize="none"
            value={identificator}
            onChange={(event) => setIdentificator(event.target.value)}
            placeholder="Nume de utilizator sau e-mail"
          />

          <label htmlFor="login-parola">Parolă</label>
          <div className="belacris-login__password">
            <input
              id="login-parola"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={parola}
              onChange={(event) => setParola(event.target.value)}
              placeholder="Introdu parola"
            />
            <button
              type="button"
              className="belacris-login__show-password"
              onClick={() => setShowPassword((previous) => !previous)}
              aria-label={showPassword ? 'Ascunde parola' : 'Afișează parola'}
              aria-pressed={showPassword}
            >
              {showPassword ? 'Ascunde' : 'Arată'}
            </button>
          </div>

          {eroare && (
            <p className="belacris-login__error" role="alert">
              {eroare}
            </p>
          )}

          <button className="belacris-login__submit" type="submit" disabled={sending}>
            {sending ? 'Se conectează...' : 'Conectare'}
            {!sending && <span aria-hidden="true">→</span>}
          </button>
        </form>

        <Recover login={identificator} />
        <Install />
        <div className="belacris-login__footer">
          <span aria-hidden="true">●</span> Acces pentru șoferi și administrator
        </div>
      </section>

      <div className="belacris-login__copyright">BELACRIS SRL · PRO MOBILA</div>
    </main>
  )
}
