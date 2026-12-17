import { Label, Sticker, cx } from '../ui'

const OP = { recall: 'cobalt', retain: 'leaf', reflect: 'rose' }

export default function MemoryPanel({ events, freshId }) {
  return (
    <div className="flex flex-col min-h-0">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-[15px] font-medium">Memory activity</h2>
        <div className="flex gap-2">
          {Object.entries(OP).map(([k, c]) => <Sticker key={k} color={c}>{k}</Sticker>)}
        </div>
      </div>
      <div className="rounded-xl border border-line bg-sheet flex-1 min-h-0 overflow-auto max-h-[900px]">
        {events.length === 0 ? (
          <div className="p-5 text-sm leading-6 text-ink-2">
            Nothing yet. Reset the demo to seed ten past incidents into the team bank, then triage an alert.
            Every recall, retain and reflect shows up here as it happens.
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {events.map((e) => <Event key={e.id} e={e} fresh={e.id >= freshId} />)}
          </ol>
        )}
      </div>
    </div>
  )
}

function Event({ e, fresh }) {
  const blank = e.bank_id?.endsWith('blank')
  return (
    <li className={cx('px-4 py-3.5', fresh && 'rise')}>
      <div className="flex items-center gap-2">
        <Sticker color={OP[e.op] || 'paper'}>{e.op}</Sticker>
        {e.label && <span className="text-[13px] text-ink">{e.label}</span>}
        <span className="ml-auto font-mono text-[11px] text-ink-3 tabular">{e.ts.slice(11, 19)}</span>
      </div>
      <div className="mt-1.5 font-mono text-[10px] text-ink-3 break-all">
        {e.bank_id}{blank ? ' · empty bank' : ''}{e.incident_id ? ` · ${e.incident_id}` : ''}
      </div>

      {e.error ? (
        <div className="mt-2 text-[13px] text-ember">{e.error}</div>
      ) : e.op === 'recall' ? (
        <>
          <div className="mt-2 text-[13px] leading-5 text-ink-2 break-words">“{e.query_or_content.slice(0, 150)}”</div>
          <Label className="mt-1.5">{e.result_count} result{e.result_count === 1 ? '' : 's'}</Label>
          {(e.items || []).slice(0, 4).map((m, i) => (
            <div key={i} className="mt-2 pl-3 border-l-2 border-cobalt/30">
              <div className="font-mono text-[10px] text-ink-3">
                {m.type}{m.date ? ` · ${String(m.date).slice(0, 10)}` : ''}{m.document_id ? ` · ${m.document_id}` : ''}
              </div>
              <div className="text-[13px] leading-5 text-ink line-clamp-3">{m.text}</div>
            </div>
          ))}
        </>
      ) : e.op === 'reflect' ? (
        <div className="mt-2 rounded-[4px] bg-rose-soft px-3 py-2.5">
          {e.result && typeof e.result === 'object' ? (
            <>
              <div className="text-[13px] leading-5 text-ink font-medium">{e.result.rule}</div>
              {e.result.first_signal_to_check && <div className="mt-1 text-[12px] leading-5 text-ink-2">First check: {e.result.first_signal_to_check}</div>}
            </>
          ) : <div className="text-[13px] leading-5 text-ink">{String(e.result || '').slice(0, 300)}</div>}
        </div>
      ) : (
        <div className="mt-2 text-[13px] leading-5 text-ink-2 whitespace-pre-line line-clamp-4 break-words">{e.query_or_content}</div>
      )}
    </li>
  )
}
