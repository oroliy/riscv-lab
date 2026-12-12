import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Copy, X } from 'lucide-react'

export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === ref.current) close()
      }}
    >
      <section>
        <div className="heading">
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </section>
    </dialog>
  )
}
export function Dropdown({
  label,
  values,
  selected,
  set,
  icon,
  compact = false,
}: {
  label: string
  values: string[]
  selected: string
  set: (s: string) => void
  icon?: ReactNode
  compact?: boolean
}) {
  const [open, toggle] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function click(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div
      className={'dropdown ' + (compact ? 'compact' : '')}
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false)
      }}
    >
      <button
        className={'select ' + (open ? 'open' : '')}
        aria-label={label + ' · ' + selected}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {icon}
        <span>{selected}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="menu">
          {values.map((s) => (
            <button
              key={s}
              className={selected === s ? 'chosen' : ''}
              onClick={() => {
                toggle(false)
                set(s)
              }}
            >
              {s}
              {selected === s && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function CopyButton({ text }: { text: string }) {
  const [state, set] = useState('')
  return (
    <button
      className="icon copy"
      title={'复制 ' + text}
      aria-label={'复制 ' + text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('已复制')
        } catch {
          set('请手动复制')
        }
        setTimeout(() => set(''), 1400)
      }}
    >
      {state ? <small>{state}</small> : <Copy size={16} />}
    </button>
  )
}
export function Assembly({ text }: { text: string }) {
  const [name, ...rest] = text.split(' ')
  return (
    <code>
      <strong>{name}</strong>
      {' ' + rest.join(' ')}
    </code>
  )
}
