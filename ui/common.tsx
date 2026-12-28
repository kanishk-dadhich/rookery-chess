import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Profile } from '../shared/model.ts'

export function Avatar({ person, className='' }: { person: Profile, className?: string }) {
  return <img className={'avatar ' + className} src={'./art/player-' + person.avatar + '.webp'} alt="" draggable={false} />
}

export function Sprig() {
  return <svg aria-hidden="true" className="sprig" viewBox="0 0 96 50" fill="currentColor">
    <path d="M4 41Q50 39 86 6M24 38L45 14M47 31L77 31M62 22L64 8" fill="none" stroke="currentColor" strokeWidth="1.45"/>
    <path d="M23 38Q11 34 10 17Q26 23 23 38ZM31 31Q30 16 49 8Q46 23 31 31ZM46 31Q43 16 58 8Q56 23 46 31ZM61 22Q56 13 67 1Q70 14 61 22ZM71 17Q75 3 94 2Q88 15 71 17ZM33 36Q48 33 56 46Q41 48 33 36ZM53 31Q70 27 82 36Q66 42 53 31ZM66 21Q82 12 94 22Q82 28 66 21Z"/>
  </svg>
}

export function Dialog({ title, onClose, children, wide = false, className = '' }: {
  title: string, onClose: () => void, children: ReactNode, wide?: boolean, className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { dialog.close(); document.body.style.overflow = prev }
  }, [])
  return <dialog ref={ref} aria-labelledby={id} className={(wide?'wide ':'') + className}
    onCancel={e => { e.preventDefault(); onClose() }}
    onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="dialog-content">
      <div className="dialog-heading"><h2 id={id}>{title}</h2><button className="icon" aria-label="Close" onClick={onClose}><X/></button></div>
      {children}
    </div>
  </dialog>
}
export function ActionButton({label, onClick, disabled=false, children, className=''}: {
  label: string, onClick:()=>void, disabled?:boolean, children: ReactNode, className?:string
}) {
  return <button type="button" disabled={disabled} className={'icon ' + className} title={label} aria-label={label} onClick={onClick}>{children}</button>
}

