import { useState } from 'react'
import { initializeApp, deleteApp } from 'firebase/app'
import {
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
} from 'firebase/auth'
import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { auth, db } from './firebase'

export function Accounts() {
  const [busy, wait] = useState(false),
    [message, show] = useState('')
  async function create(e) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget,
      data = new FormData(form)
    const name = data.get('name').trim(),
      username = data.get('username').trim().toLowerCase(),
      role = data.get('role')
    if (!name || !/^[a-z0-9_-]{3,30}$/.test(username))
      return show(
        'Folosește 3–30 de litere fără diacritice, cifre, _ sau - pentru utilizator și completează numele.',
      )
    if (!navigator.onLine) return show('Reconectează-te înainte de creare.')
    wait(true)
    show('')
    const app = initializeApp(auth.app.options, 'provision-' + crypto.randomUUID())
    try {
      const secondary = initializeAuth(app, { persistence: inMemoryPersistence })
      const { user } = await createUserWithEmailAndPassword(
        secondary,
        'belacris-' + username + '@example.com',
        data.get('password'),
      )
      try {
        await setDoc(doc(db, 'users', user.uid), { name, username, role, active: true })
      } catch {
        try {
          await deleteUser(user)
        } catch {
          return show('Profil nesalvat. Verifică în Firebase Authentication contul ' + username + '.')
        }
        return show('Profil nesalvat. Contul nou a fost anulat.')
      }
      form.reset()
      show(
        'Cont activ · ' +
          username +
          ' · ' +
          (role === 'admin' ? 'Administrator cu drept de aprobare' : 'Șofer'),
      )
    } catch (err) {
      show(
        err.code === 'auth/email-already-in-use'
          ? 'Utilizator deja folosit. Alege altul.'
          : 'Crearea a eșuat. Verifică parola și conexiunea.',
      )
    } finally {
      wait(false)
      await deleteApp(app)
    }
  }
  return (
    <details className="ops no-print">
      <summary>Panou tehnic · Creează cont</summary>
      <p>
        Șoferii își completează propriile foi. Administratorii pot consulta flota și aproba foile trimise.
      </p>
      <form onSubmit={create} autoComplete="off">
        <label>
          Nume complet
          <input name="name" required maxLength={100} />
        </label>
        <label>
          Utilizator
          <input
            name="username"
            required
            minLength={3}
            maxLength={30}
            autoCapitalize="none"
            placeholder="ex. ion_pop"
          />
        </label>
        <label>
          Rol
          <select name="role">
            <option value="sofer">Șofer</option>
            <option value="admin">Administrator · aprobare</option>
          </select>
        </label>
        <label>
          Parolă (min. 12 caractere)
          <input name="password" type="password" required minLength={12} autoComplete="new-password" />
        </label>
        <button disabled={busy}>{busy ? 'Se creează…' : 'Creează cont'}</button>
      </form>
      <div role="status">{message}</div>
    </details>
  )
}
export function Access({ user }) {
  const [msg, set] = useState('')
  if (user.id === auth.currentUser.uid || !['admin', 'sofer'].includes(user.role)) return null
  async function change() {
    const action = user.active ? 'Suspendă' : 'Reactivează'
    if (!confirm(action + ' accesul pentru ' + user.name + '?')) return
    set('Se salvează…')
    try {
      await updateDoc(doc(db, 'users', user.id), { active: !user.active })
      set('')
    } catch {
      set('Modificarea nu a fost salvată.')
    }
  }
  return (
    <div>
      <button disabled={msg === 'Se salvează…'} onClick={change}>
        {user.active ? 'Suspendă accesul' : 'Reactivează accesul'}
      </button>{' '}
      {msg}
    </div>
  )
}
