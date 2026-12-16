import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export default function SheetView({ children, navigation }) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!full) return
    function onKey(e) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open],.overlay')) setFull(false)
    }
    function sync() {
      if (!document.fullscreenElement) setFull(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', sync)
    }
  }, [full])
  function toggleFull() {
    if (full && document.fullscreenElement) document.exitFullscreen().catch(() => {})
    if (!full && document.fullscreenEnabled) document.documentElement.requestFullscreen().catch(() => {})
    setFull(!full)
  }
  const panel = useRef(null)
  const drag = useRef(null)
  const anchor = useRef(null)
  const [pan, setPan] = useState(false)
  const [zoom, setZoom] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('belacris.zoom'))
      if (saved >= 20 && saved <= 200) return saved
    } catch {
      /* Storage is optional. */
    }
    return 100
  })
  function resize(next) {
    const value = Math.max(20, Math.min(200, next))
    if (zoom === value) return
    const el = panel.current
    const rect = el.firstElementChild.getBoundingClientRect()
    const frame = el.getBoundingClientRect()
    anchor.current = [
      (frame.left + el.clientWidth / 2 - rect.left) / rect.width,
      (frame.top + el.clientHeight / 2 - rect.top) / rect.height,
    ]
    setZoom(value)
    try {
      localStorage.setItem('belacris.zoom', String(value))
    } catch {
      /* Private browsing. */
    }
  }
  useLayoutEffect(() => {
    if (!anchor.current) return
    const el = panel.current
    const rect = el.firstElementChild.getBoundingClientRect()
    const frame = el.getBoundingClientRect()
    const [x, y] = anchor.current
    el.scrollBy(
      rect.left - frame.left + x * rect.width - el.clientWidth / 2,
      rect.top - frame.top + y * rect.height - el.clientHeight / 2,
    )
    anchor.current = null
  }, [zoom])
  function start(e) {
    if (!pan || !e.isPrimary || e.button !== 0) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop }
  }
  function move(e) {
    const from = drag.current
    if (!pan || from?.id !== e.pointerId) return
    e.currentTarget.scrollTo(from.x - e.clientX, from.y - e.clientY)
  }
  return (
    <div className={full ? 'sheet-frame expanded' : 'sheet-frame'}>
      {navigation}
      <div className="sheet-tools" role="group" aria-label="Vizualizare foaie">
        <button aria-label="Micșorează" disabled={zoom <= 20} onClick={() => resize(zoom - 10)}>
          −
        </button>
        <button aria-label="Revino la 100%" title="Revino la 100%" onClick={() => resize(100)}>
          {zoom}%
        </button>
        <button aria-label="Mărește" disabled={zoom >= 200} onClick={() => resize(zoom + 10)}>
          +
        </button>
        <button onClick={() => resize(Math.floor((panel.current.clientWidth - 34) / 16))}>Pe lățime</button>
        <button aria-pressed={pan} onClick={() => setPan(!pan)}>
          {pan ? 'Oprește mutarea' : 'Mută tabelul'}
        </button>
        <button className="expand-button" aria-pressed={full} onClick={toggleFull}>
          {full ? 'Ieși din ecran complet' : 'Ecran complet'}
        </button>
        {pan && <small>Trage foaia cu mouse-ul sau cu degetul.</small>}
      </div>
      <div
        ref={panel}
        className={'sheet-scroll' + (pan ? ' moving' : '')}
        onPointerDown={start}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <div className="route-sheet" inert={pan} style={{ zoom: zoom / 100 }}>
          {children}
        </div>
      </div>
    </div>
  )
}
