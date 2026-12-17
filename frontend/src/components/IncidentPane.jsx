const STATUS = {
  open: 'bg-red-500/15 text-red-300 border-red-800',
  triaged: 'bg-amber-500/15 text-amber-300 border-amber-800',
  resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-800',
}

export default function IncidentPane({ incidents, selected, onSelect, incident, evidence }) {
  const evidenceKeys = new Set(evidence.map((l) => l.ts + l.message))
  return (
    <aside className="flex flex-col min-h-0">
      <div className="p-3 border-b border-slate-800 space-y-1.5">
        <div className="text-xs uppercase tracking-wide text-slate-500 px-1">Live alerts</div>
        {incidents.map((i) => (
          <button key={i.id} onClick={() => onSelect(i.id)}
            className={`w-full text-left px-3 py-2 rounded-lg border ${selected === i.id ? 'border-violet-600 bg-violet-950/40' : 'border-slate-800 hover:bg-slate-900'}`}>
            <div className="flex items-center gap-2">
              <span className="mono text-xs text-slate-400">{i.id}</span>
              <span className="text-sm truncate">{i.title}</span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="mono text-xs text-slate-500">{i.service}</span>
              <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded border ${STATUS[i.status] || STATUS.open}`}>{i.status}</span>
            </div>
          </button>
        ))}
      </div>
      {incident ? (
        <div className="flex-1 overflow-auto p-4 space-y-3">
          <div>
            <div className="text-xs text-slate-500 mono">{incident.service} · {new Date(incident.started_at).toUTCString().slice(5, 22)} UTC</div>
            <p className="mt-1 text-sm leading-relaxed">{incident.alert_text}</p>
            <div className="mt-2 text-xs text-slate-400">
              {incident.error_count} errors in {incident.log_line_count} log lines
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">Log preview</div>
            <div className="mono text-[11px] leading-snug space-y-0.5">
              {incident.log_preview.map((l) => {
                const hit = evidenceKeys.has(l.ts + l.message) || evidence.some((e) => e.message === l.message)
                return (
                  <div key={l.ts + l.trace_id}
                    className={`px-1.5 py-0.5 rounded ${hit ? 'bg-violet-600/30 ring-1 ring-violet-500' : ''}`}>
                    <span className="text-slate-500">{l.ts.slice(11, 19)} </span>
                    <span className={l.level === 'ERROR' ? 'text-red-400' : l.level === 'WARN' ? 'text-amber-300' : 'text-slate-400'}>{l.level.padEnd(5)} </span>
                    <span className="text-slate-500">{l.host} </span>
                    <span className="text-slate-200">{l.message}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 text-sm text-slate-500">Loading incident…</div>
      )}
    </aside>
  )
}
