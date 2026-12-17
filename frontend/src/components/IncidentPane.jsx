import { Label, Note, Sticker, Tape, cx } from '../ui'

const STATUS = { open: ['rose', 'open'], triaged: ['sun', 'triaged'], resolved: ['leaf', 'resolved'] }

export function AlertList({ incidents, selected, onSelect }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-[15px] font-medium">Live alerts</h2>
        <Label>{incidents.length} synthetic scenarios</Label>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
        {incidents.map((i) => {
          const [color, text] = STATUS[i.status] || STATUS.open
          const on = selected === i.id
          return (
            <li key={i.id}>
              <button onClick={() => onSelect(i.id)} aria-pressed={on}
                className={cx('w-full text-left rounded-lg border px-3.5 py-3 transition-colors duration-150',
                  on ? 'border-ink bg-card shadow-[2px_2px_0_var(--color-ink)]' : 'border-line bg-sheet hover:border-ink-3')}>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-ink-3">{i.id}</span>
                  <span className="font-mono text-[11px] text-ink-2">{i.service}</span>
                  <Sticker color={color} className="ml-auto">{text}</Sticker>
                </div>
                <div className="mt-1.5 text-sm leading-5 text-ink">{i.title}</div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function IncidentSheet({ incident, evidence }) {
  if (!incident) return <div className="h-64 rounded-xl border border-line bg-sheet animate-pulse" />
  const cited = new Set(evidence.map((l) => l.message))
  const when = new Date(incident.started_at)
  return (
    <article className="relative rounded-xl border border-line bg-ruled px-5 pt-6 pb-5">
      <Tape className="-top-2 left-8" />
      <Tape className="-top-2 right-8" angle={7} color="rgb(36 70 216 / 0.25)" />
      <div className="flex items-center gap-2">
        <Sticker color="ink">{incident.id}</Sticker>
        <span className="font-mono text-[11px] text-ink-2">{incident.service}</span>
        <span className="ml-auto font-mono text-[11px] text-ink-3 tabular">
          {when.toISOString().slice(0, 10)} {when.toISOString().slice(11, 16)} UTC
        </span>
      </div>
      <p className="mt-4 text-[17px] leading-7 text-ink text-balance">{incident.alert_text}</p>
      <div className="mt-3 flex items-center gap-3">
        <span className="font-mono text-[11px] text-ink-2 tabular">{incident.error_count} errors · {incident.log_line_count} lines</span>
        {cited.size > 0 && <Note arrow="down" className="ml-auto text-cobalt">cited by the agent</Note>}
      </div>

      <Label className="mt-5 mb-2">log tail from the moment the alert fired</Label>
      <div className="rounded-lg border border-line bg-card overflow-hidden">
        <div className="max-h-[360px] overflow-auto py-1.5 font-mono text-[11px] leading-[18px]">
          {incident.log_preview.map((l) => {
            const hit = cited.has(l.message)
            return (
              <div key={l.ts + l.trace_id}
                className={cx('grid grid-cols-[52px_38px_1fr] gap-1.5 px-2.5 py-0.5', hit && 'bg-cobalt-soft shadow-[inset_2px_0_0_var(--color-cobalt)]')}>
                <span className="text-ink-3 tabular">{l.ts.slice(11, 19)}</span>
                <span className={l.level === 'ERROR' ? 'text-ember' : l.level === 'WARN' ? 'text-[#a77d00]' : 'text-ink-3'}>{l.level}</span>
                <span className="text-ink break-words" title={l.host}>{l.message}</span>
              </div>
            )
          })}
        </div>
      </div>
    </article>
  )
}
