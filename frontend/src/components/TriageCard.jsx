import { Dot, FolderTab, Label, Note, Spinner, Sticker, Tape, cx } from '../ui'

const fmtDate = (d) => {
  if (!d) return ''
  const dt = new Date(d)
  return isNaN(dt) ? d : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const TAB = {
  on: { label: 'With Hindsight memory', color: 'cobalt', ring: 'border-cobalt' },
  off: { label: 'Without memory', color: 'ink', ring: 'border-ink' },
}

export default function TriageCard({ mode, result, loading }) {
  const t = TAB[mode]
  return (
    <div className="min-w-0 flex flex-col">
      <FolderTab color={t.color} className="self-start">
        <span aria-hidden="true">◆</span> {t.label}
      </FolderTab>
      <div className={cx('flex-1 rounded-b-xl rounded-tr-xl border-2 bg-sheet', t.ring)}>
        {loading ? <Loading mode={mode} /> : result ? <Result r={result} mode={mode} /> : <Empty mode={mode} />}
      </div>
    </div>
  )
}

function Empty({ mode }) {
  return (
    <div className="p-6 min-h-[180px] md:min-h-[300px] flex flex-col justify-between gap-6">
      <p className="text-[15px] leading-6 text-ink-2 max-w-[38ch]">
        {mode === 'on'
          ? 'Recalls past incidents and runbook rules from the team bank, then checks them against the logs.'
          : 'Same model, prompt and logs, but recalls from an empty bank. This is what an assistant without memory can do.'}
      </p>
      <Note className={mode === 'on' ? 'text-cobalt' : ''}>press triage to run</Note>
    </div>
  )
}

function Loading({ mode }) {
  return (
    <div className="p-6 min-h-[300px] flex flex-col gap-3 justify-center items-start">
      <Spinner className={mode === 'on' ? 'text-cobalt' : 'text-ink'} />
      <div className="font-mono text-xs text-ink-2">
        {mode === 'on' ? 'recalling from the team bank, reading logs' : 'recalling from an empty bank, reading logs'}
      </div>
    </div>
  )
}

function Metric({ value, unit, label, tone }) {
  return (
    <div>
      <div className="flex items-end gap-1">
        <Dot className={cx('text-[40px] tabular', tone)}>{value}</Dot>
        {unit && <span className="font-mono text-[11px] text-ink-3 pb-1">{unit}</span>}
      </div>
      <Label className="mt-1">{label}</Label>
    </div>
  )
}

function Confidence({ value, mode }) {
  const filled = Math.round(value * 20)
  return (
    <div className="flex gap-[3px]" role="meter" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Confidence">
      {Array.from({ length: 20 }).map((_, i) => (
        <span key={i} className={cx('w-[7px] h-[7px] rounded-full', i < filled ? (mode === 'on' ? 'bg-cobalt' : 'bg-ink') : 'bg-line')} />
      ))}
    </div>
  )
}

function Result({ r, mode }) {
  const pct = Math.round(r.confidence * 100)
  const tone = mode === 'on' ? 'text-cobalt' : 'text-ink'
  return (
    <div className="p-5 md:p-6 space-y-6 rise">
      <div className="grid grid-cols-3 gap-4 pb-5 border-b border-line">
        <Metric value={r.sim_minutes} unit="min" label="to cause" tone={tone} />
        <Metric value={r.steps} label="agent steps" tone={tone} />
        <Metric value={pct} unit="%" label="confidence" tone={tone} />
      </div>

      {(r.memory_status === 'unavailable' || r.error) && (
        <div className="rounded-lg border border-ember/40 bg-card px-3 py-2 text-sm text-ember">
          {r.error || 'Memory unavailable: answered from the logs only.'}
        </div>
      )}

      {r.precedent ? (
        <div className="relative rotate-[-0.6deg] rounded-[4px] bg-sun px-4 pt-4 pb-3 shadow-[2px_2px_0_var(--color-ink)]">
          <Tape className="-top-2 left-1/2 -translate-x-1/2" color="rgb(255 255 255 / 0.6)" angle={-3} />
          <div className="font-hand text-[16px] text-ink-2">precedent found</div>
          <div className="mt-1 text-[15px] leading-6 text-ink">
            Matches <b className="font-semibold">{r.precedent.incident_id}</b>
            {r.precedent.date ? ` from ${fmtDate(r.precedent.date)}` : ''}
            {r.precedent.minutes ? `, fixed in ${r.precedent.minutes} min` : ''}
          </div>
          {r.precedent.fix && <div className="mt-1 text-sm leading-5 text-ink-2">Fix then: {r.precedent.fix}</div>}
        </div>
      ) : (
        <div className="rounded-[4px] border border-dashed border-ink-3 px-4 py-3">
          <div className="font-hand text-[16px] text-ink-2">no precedent</div>
          <div className="text-sm text-ink-2">Reasoning from the logs alone.</div>
        </div>
      )}

      {r.rule_applied && (
        <div className="rounded-[4px] bg-mint px-4 py-3 shadow-[2px_2px_0_var(--color-ink)]">
          <Sticker color="paper">runbook rule applied</Sticker>
          <div className="mt-2 text-sm leading-5 text-ink">{r.rule_applied}</div>
        </div>
      )}

      <div>
        <Label>likely cause</Label>
        <p className="mt-1.5 text-[17px] leading-7 text-ink">{r.cause}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Confidence value={r.confidence} mode={mode} />
          <span className="font-mono text-[11px] text-ink-3">{r.root_cause_category}</span>
          {r.correct !== null && (
            <Sticker color={r.correct ? 'leaf' : 'rose'} className="ml-auto">{r.correct ? 'right cause' : 'missed cause'}</Sticker>
          )}
        </div>
      </div>

      {r.evidence?.length > 0 && (
        <div>
          <Label>evidence from the logs</Label>
          <ul className="mt-2 space-y-1.5">
            {r.evidence.map((e, i) => (
              <li key={i} className="font-mono text-[11px] leading-[18px] rounded-md border border-line bg-card px-2.5 py-1.5 text-ink break-words">{e}</li>
            ))}
          </ul>
        </div>
      )}

      {r.next_steps?.length > 0 && (
        <div>
          <Label>next steps</Label>
          <ol className="mt-2 space-y-2">
            {r.next_steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[22px_1fr] gap-2 text-sm leading-5 text-ink">
                <span className="font-mono text-[11px] text-ink-3 pt-px tabular">{String(i + 1).padStart(2, '0')}</span>
                <span className="break-words">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {r.notes && <Note className={cx('text-[16px]', mode === 'on' ? 'text-cobalt' : '')}>{r.notes}</Note>}

      <details className="group border-t border-line pt-4">
        <summary className="cursor-pointer select-none list-none flex items-center gap-2 font-mono text-[11px] text-ink-2 hover:text-ink">
          <span className="transition-transform duration-150 group-open:rotate-90">›</span>
          agent trace · {r.steps} steps · {r.recalled.length} memories recalled
        </summary>
        <ol className="mt-3 space-y-1 font-mono text-[11px] leading-[18px]">
          {r.trace.map((s, i) => (
            <li key={i} className="grid grid-cols-[34px_52px_1fr] gap-2">
              <span className="text-ink-3 tabular">+{s.minutes}m</span>
              <span className={s.kind === 'recall' ? 'text-cobalt' : s.kind === 'llm' ? 'text-ink' : 'text-[#a77d00]'}>{s.kind}</span>
              <span className="text-ink-2 break-words">{s.detail}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}
