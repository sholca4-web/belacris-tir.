import { useId, useState, useEffect } from 'react'

// The outline is in the reference photo's original 91 × 218 coordinate system.
const outline = `M37 78 Q23 69 16 48 L14 33 17 26 21 24 24 30 25 18 29 18 32 21 32 14 35 12 38 14 39 5 43 2 47 5 52 15 53 9 57 11 63 22 69 33 Q77 55 64 68 L53 80 54 86 65 96 75 102 79 110 76 121 72 130 77 133 74 157 68 202 Q63 211 46 211 Q27 211 23 203 L15 134 17 131 26 130 23 123 12 117 8 111 10 101 12 96 10 90 14 94 18 88 23 86 20 94 17 96 17 100 24 98 33 89 36 85 Z
M29 100 L17 108 18 112 31 119 35 125 35 116 Z
M57 100 L66 106 71 112 67 121 63 128 55 128 59 115 Z`

const photo = Object.values(
  import.meta.glob('./assets/groot-photo.{png,jpg,jpeg,webp}', { eager: true, import: 'default' }),
)[0]
export default function GrootAvatar({ owner }) {
  const [preview, setPreview] = useState(null)
  const src = preview || photo
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  const clip = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [large, set] = useState(false)
  return (
    <div className="groot-photo">
      {!src ? (
        <img src="/groot.png" alt="" width="58" height="58" style={{ objectFit: 'contain' }} />
      ) : (
        <button
          type="button"
          className="groot-avatar"
          aria-label="Mărește sau micșorează sigla Groot"
          aria-pressed={large}
          onClick={() => set(!large)}
        >
          <svg width={large ? 91 : 48} height={large ? 218 : 115} viewBox="0 0 91 218" aria-hidden="true">
            <defs>
              <clipPath id={clip}>
                <path clipRule="evenodd" d={outline} />
              </clipPath>
            </defs>
            <image
              href={src}
              width="91"
              height="218"
              preserveAspectRatio="none"
              clipPath={'url(#' + clip + ')'}
            />
          </svg>
        </button>
      )}
      {!photo && owner && (
        <details>
          <summary>Probă foto</summary>
          <label>
            Fotografia originală · doar pe acest ecran
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files[0]
                if (file && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
                  setPreview(URL.createObjectURL(file))
              }}
            />
          </label>
          {preview && <button onClick={() => setPreview(null)}>Anulează proba</button>}
        </details>
      )}
    </div>
  )
}
