const fmtDate = (d) => {
  if (!d) return ''
  const dt = new Date(d)
  return isNaN(dt) ? d : dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function TriageCard({ mode, result }) {
  const on = mode === 'on'
  const title = on ? 'With Hindsight memory' : 'Without memory'
  const accent = on ? 'border-violet-700' : 'border-slate-700'
  if (!result) {
    return (
      <div className={`rounded-xl border ${accent} border-dashed p-5 text-sm text-slate-500`}>
        <div className="font-medium text-slate-300 mb-1">{title}</div>
        {on ? 'Recalls past incidents and runbook rules from the team bank before reading the logs.'
          : 'Same model, same prompt, same logs, but recalls from an empty bank.'}
      </div>
    )
  }
  const pct = Math.round(result.confidence * 100)
  return (
    <div className={`rounded-xl border ${accent} bg-slate-900/50 flex flex-col`}>
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-slate-800">
        <div className={`font-medium ${on ? 'text-violet-300' : 'text-slate-300'}`}>{title}</div>
        <div className="ml-auto flex gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-slate-800">{result.steps} steps</span>
          <span className="px-2 py-0.5 rounded bg-slate-800">~{result.sim_minutes} min</span>
          {result.correct !== null && (
            <span className={`px-2 py-0.5 rounded ${result.correct ? 'bg-emerald-900 text-emerald-200' : 'bg-red-900/70 text-red-200'}`}>
              {result.correct ? 'right cause' : 'missed cause'}
            </span>
          )}
        </div>
      </div>
      <div className="p-4 space-y-4 text-sm">
        {result.memory_status === 'unavailable' && (
          <div className="text-xs px-2 py-1 rounded bg-amber-950 text-amber-200">Memory unavailable: answered from logs only.</div>
        )}
        {result.error && <div className="text-xs px-2 py-1 rounded bg-red-950 text-red-200">{result.error}</div>}

        {result.precedent ? (
          <div className="rounded-lg bg-violet-950/60 border border-violet-800 px-3 py-2">
            <div className="text-xs text-violet-300 uppercase tracking-wide">Precedent found</div>
            <div className="mt-0.5">
              Matches <b>{result.precedent.incident_id}</b>{result.precedent.date ? ` from ${fmtDate(result.precedent.date)}` : ''}
              {result.precedent.minutes ? ` (fixed in ${result.precedent.minutes} min)` : ''}
            </div>
            {result.precedent.fix && <div className="text-slate-300 text-xs mt-1">Fix then: {result.precedent.fix}</div>}
          </div>
        ) : (
          <div className="rounded-lg bg-slate-800/60 border border-slate-700 px-3 py-2 text-xs text-slate-400">No precedent: reasoning from the logs alone.</div>
        )}

        {result.rule_applied && (
          <div className="rounded-lg bg-fuchsia-950/50 border border-fuchsia-800 px-3 py-2 text-xs">
            <span className="text-fuchsia-300 uppercase tracking-wide">Runbook rule applied: </span>{result.rule_applied}
          </div>
        )}

        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">Likely cause</div>
          <div className="mt-1 leading-relaxed">{result.cause}</div>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded bg-slate-800 overflow-hidden">
              <div className={`h-full ${pct >= 70 ? 'bg-emerald-500' : pct >= 45 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-slate-400">{pct}% confidence</span>
            <span className="mono text-[10px] text-slate-500">{result.root_cause_category}</span>
          </div>
        </div>

        {result.evidence?.length > 0 && (
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Evidence from logs</div>
            <ul className="mt-1 space-y-1">
              {result.evidence.map((e, i) => <li key={i} className="mono text-[11px] bg-slate-950 rounded px-2 py-1 text-slate-300">{e}</li>)}
            </ul>
          </div>
        )}

        {result.next_steps?.length > 0 && (
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Next steps</div>
            <ol className="mt-1 list-decimal list-inside space-y-1 text-slate-200">
              {result.next_steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </div>
        )}

        {result.notes && <div className="text-xs text-slate-400 italic">{result.notes}</div>}

        <details className="text-xs text-slate-400">
          <summary className="cursor-pointer select-none">Agent trace ({result.steps} steps, {result.recalled.length} memories recalled)</summary>
          <ol className="mt-2 space-y-0.5 mono">
            {result.trace.map((s, i) => (
              <li key={i}><span className="text-slate-500">+{s.minutes}m</span> <span className={s.kind === 'recall' ? 'text-sky-300' : s.kind === 'llm' ? 'text-slate-300' : 'text-amber-200'}>{s.kind}</span> {s.detail}</li>
            ))}
          </ol>
        </details>
      </div>
    </div>
  )
}
