const STYLE = {
  recall: { dot: 'bg-sky-400', text: 'text-sky-300', border: 'border-sky-900' },
  retain: { dot: 'bg-emerald-400', text: 'text-emerald-300', border: 'border-emerald-900' },
  reflect: { dot: 'bg-fuchsia-400', text: 'text-fuchsia-300', border: 'border-fuchsia-900' },
}

const short = (d) => (d ? String(d).slice(0, 10) : '')

export default function MemoryPanel({ events }) {
  return (
    <aside className="flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center">
        <div className="font-medium">Memory activity</div>
        <div className="ml-auto flex gap-2 text-[10px]">
          {Object.entries(STYLE).map(([k, s]) => (
            <span key={k} className="flex items-center gap-1 text-slate-400"><span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />{k}</span>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-auto p-3 space-y-2">
        {events.length === 0 && (
          <div className="text-sm text-slate-500 p-2">No memory activity yet. Press Reset demo to seed the team bank, then triage an alert.</div>
        )}
        {events.map((e) => <Event key={e.id} e={e} />)}
      </div>
    </aside>
  )
}

function Event({ e }) {
  const s = STYLE[e.op] || STYLE.recall
  const blank = e.bank_id?.endsWith('blank')
  return (
    <div className={`rounded-lg border ${s.border} bg-slate-900/60 p-2.5 text-xs`}>
      <div className="flex items-center gap-2">
        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
        <span className={`font-medium ${s.text}`}>{e.op}</span>
        {e.label && <span className="text-slate-400">{e.label}</span>}
        <span className="ml-auto text-slate-500 mono">{e.ts.slice(11, 19)}</span>
      </div>
      <div className="mt-1 text-slate-500 mono text-[10px]">{e.bank_id}{blank ? ' (empty comparison bank)' : ''}{e.incident_id ? ` · ${e.incident_id}` : ''}</div>
      {e.error ? (
        <div className="mt-1 text-amber-300">{e.error}</div>
      ) : e.op === 'recall' ? (
        <>
          <div className="mt-1 text-slate-300">“{e.query_or_content.slice(0, 140)}”</div>
          <div className="mt-1 text-slate-400">{e.result_count} result{e.result_count === 1 ? '' : 's'}</div>
          {(e.items || []).slice(0, 4).map((m, i) => (
            <div key={i} className="mt-1.5 pl-2 border-l border-slate-700">
              <div className="text-[10px] text-slate-500">{m.type}{m.date ? ` · ${short(m.date)}` : ''}{m.document_id ? ` · ${m.document_id}` : ''}</div>
              <div className="text-slate-300 line-clamp-3">{m.text}</div>
            </div>
          ))}
        </>
      ) : e.op === 'reflect' ? (
        <div className="mt-1 text-slate-200">
          {e.result && typeof e.result === 'object' ? (
            <>
              <div className="font-medium">{e.result.rule}</div>
              {e.result.first_signal_to_check && <div className="text-slate-400 mt-0.5">First check: {e.result.first_signal_to_check}</div>}
            </>
          ) : String(e.result || '').slice(0, 300)}
        </div>
      ) : (
        <div className="mt-1 text-slate-300 whitespace-pre-line line-clamp-4">{e.query_or_content}</div>
      )}
    </div>
  )
}
