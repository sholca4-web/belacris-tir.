import { useState } from 'react'

export default function GrootAvatar() {
  const [large, setLarge] = useState(false)
  return (
    <button
      type="button"
      className="groot-avatar"
      aria-label={large ? 'Micșorează sigla Groot' : 'Mărește sigla Groot'}
      aria-pressed={large}
      onClick={() => setLarge(!large)}
    >
      <img src="/groot.svg" alt="" width={large ? 176 : 66} height={large ? 243 : 91} />
    </button>
  )
}
