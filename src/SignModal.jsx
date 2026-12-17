import { useEffect, useRef } from 'react'
export default function SignModal({ onSave, onClose }) {
  const canvas = useRef(null)
  const drawing = useRef(false)
  useEffect(() => {
    const el = canvas.current
    const ctx = el.getContext('2d')
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#111827'
  }, [])
  function coords(e) {
    const r = canvas.current.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) * canvas.current.width) / r.width,
      y: ((e.clientY - r.top) * canvas.current.height) / r.height,
    }
  }
  function down(e) {
    e.preventDefault()
    canvas.current.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = coords(e)
    const ctx = canvas.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.1, p.y + 0.1)
    ctx.stroke()
  }
  function move(e) {
    if (!drawing.current) return
    const p = coords(e),
      ctx = canvas.current.getContext('2d')
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  return (
    <div className="overlay">
      <div className="modal">
        <h3>Semnează în chenar</h3>
        <p>Cu degetul pe telefon sau mouse-ul pe calculator.</p>
        <canvas
          ref={canvas}
          width="650"
          height="220"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
        <div className="actions">
          <button onClick={() => canvas.current.getContext('2d').clearRect(0, 0, 650, 220)}>Șterge</button>
          <button onClick={onClose}>Anulează</button>
          <button onClick={() => onSave(canvas.current.toDataURL('image/png'))}>Salvează semnătura</button>
        </div>
      </div>
    </div>
  )
}
