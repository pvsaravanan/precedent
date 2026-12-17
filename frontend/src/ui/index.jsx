// Precedent UI kit: the few pieces every screen is built from.

export function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}

/* Flat mark: a 3x3 dot grid where the lit dots trace a "P". */
export function Logo({ size = 28, className }) {
  const on = [[0, 0], [1, 0], [0, 1], [2, 0.5], [1, 1], [0, 2]]
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect width="28" height="28" rx="7" fill="var(--color-ink)" />
      {on.map(([x, y], i) => (
        <rect key={i} x={6 + x * 6} y={6 + y * 6} width="4" height="4" rx="1" fill="var(--color-paper)" />
      ))}
    </svg>
  )
}

/* Primary action: ink button with a coloured icon tile, secondary: hairline ghost. */
export function Button({ variant = 'primary', icon, children, className, ...props }) {
  const base = 'inline-flex items-center gap-2 h-9 rounded-lg text-sm font-medium transition-colors duration-150 active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100'
  const styles = {
    primary: 'bg-ink text-paper pl-1.5 pr-4 hover:bg-[#2a2a2a]',
    plain: 'bg-ink text-paper px-4 hover:bg-[#2a2a2a]',
    ghost: 'border border-line bg-card text-ink px-3.5 hover:border-ink-3',
    quiet: 'text-ink-2 px-3 hover:text-ink hover:bg-line-soft',
  }
  return (
    <button className={cx(base, styles[variant], className)} {...props}>
      {icon && variant === 'primary' && (
        <span className="grid place-items-center w-6 h-6 rounded-md bg-ember text-white">{icon}</span>
      )}
      {icon && variant !== 'primary' && icon}
      {children}
    </button>
  )
}

/* Monospace pill, like the node labels on a diagram. */
export function Pill({ children, active, tone = 'ink', className }) {
  const tones = {
    ink: active ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-ink-2',
    cobalt: active ? 'border-cobalt bg-cobalt text-white' : 'border-line bg-card text-ink-2',
    leaf: active ? 'border-leaf bg-leaf text-white' : 'border-line bg-card text-ink-2',
    rose: active ? 'border-rose bg-rose text-white' : 'border-line bg-card text-ink-2',
  }
  return (
    <span className={cx('inline-flex items-center h-6 px-2.5 rounded-full border font-mono text-[11px] transition-colors duration-300', tones[tone], className)}>
      {children}
    </span>
  )
}

/* Sticker label: flat colour block with a hard 1px ink shadow, slightly tilted. */
export function Sticker({ children, color = 'sun', tilt = 0, className }) {
  const colors = {
    sun: 'bg-sun text-ink', mint: 'bg-mint text-ink', rose: 'bg-rose text-white', cobalt: 'bg-cobalt text-white',
    leaf: 'bg-leaf text-white', paper: 'bg-card text-ink', ink: 'bg-ink text-paper',
  }
  return (
    <span style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
      className={cx('inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] font-pixel text-[10px] leading-4 uppercase shadow-[1px_1px_0_var(--color-ink)]', colors[color], className)}>
      {children}
    </span>
  )
}

/* Strip of translucent tape for pinning cards and notes. */
export function Tape({ className, color = 'rgb(243 201 79 / 0.55)', angle = -8 }) {
  return (
    <span aria-hidden="true" className={cx('absolute h-4 w-14 rounded-[2px]', className)}
      style={{ background: color, transform: `rotate(${angle}deg)` }} />
  )
}

/* Dot-matrix display text. */
export function Dot({ children, className, as: Tag = 'span' }) {
  return <Tag className={cx('font-dot font-extrabold tracking-[0.04em] leading-none', className)}>{children}</Tag>
}

/* Handwritten margin note with an optional arrow. */
export function Note({ children, className, arrow }) {
  return (
    <span className={cx('font-hand text-[15px] leading-tight text-ink-2 inline-flex items-center gap-1', className)}>
      {arrow === 'left' && <Arrow className="-scale-x-100" />}
      {children}
      {arrow === 'right' && <Arrow />}
      {arrow === 'down' && <Arrow className="rotate-90" />}
    </span>
  )
}

function Arrow({ className }) {
  return (
    <svg width="28" height="14" viewBox="0 0 28 14" fill="none" className={className} aria-hidden="true">
      <path d="M1 9c6-6 14-7 24-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M20 2.5l5.2 3.6-4.4 4.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* Segmented control in mono. */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex p-0.5 rounded-lg border border-line bg-card">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cx('h-8 px-3 rounded-md font-mono text-xs transition-colors duration-150',
            value === o.id ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* Small mono caption used for section labels. */
export function Label({ children, className }) {
  return <div className={cx('font-mono text-[11px] text-ink-3', className)}>{children}</div>
}

/* Folder tab header, cut corner on the right like a file divider. */
export function FolderTab({ children, color = 'ink', className }) {
  const colors = { ink: 'bg-ink text-paper', cobalt: 'bg-cobalt text-white', sun: 'bg-sun text-ink' }
  return (
    <div className={cx('inline-flex items-center gap-2 h-8 pl-3 pr-8 font-pixel text-[11px] uppercase', colors[color], className)}
      style={{ clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 100%, 0 100%)' }}>
      {children}
    </div>
  )
}

export function Spinner({ className }) {
  return (
    <span className={cx('inline-grid grid-cols-3 gap-[2px]', className)} aria-hidden="true">
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className="w-[3px] h-[3px] rounded-full bg-current" style={{ animation: `rise 900ms ${i * 70}ms infinite alternate` }} />
      ))}
    </span>
  )
}

export const icons = {
  play: <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 1.8v8.4c0 .5.5.8.9.5l6.3-4.2a.6.6 0 0 0 0-1L3.9 1.3c-.4-.3-.9 0-.9.5Z" /></svg>,
  check: <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 6.5l2.6 2.5L10 3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  reset: <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M2.5 7a4.5 4.5 0 1 0 1.4-3.3M2.5 2v2.5H5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  close: <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" strokeLinecap="round" /></svg>,
}
