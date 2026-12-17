import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { Dot, Label, Note, Sticker, Tape, cx } from '../ui'

const NOTE_COLORS = ['bg-sun', 'bg-mint', 'bg-rose-soft', 'bg-cobalt-soft']

export default function LearningView({ incidents, newRuleId }) {
  const [metrics, setMetrics] = useState([])
  const [rules, setRules] = useState([])

  useEffect(() => {
    api.metrics().then(setMetrics).catch(() => {})
    api.rules().then(setRules).catch(() => {})
  }, [])

  const rows = incidents.map((i) => {
    const on = metrics.find((m) => m.incident_id === i.id && m.mode === 'on')
    const off = metrics.find((m) => m.incident_id === i.id && m.mode === 'off')
    return { id: i.id, service: i.service, name: i.id, off: off?.sim_minutes ?? null, on: on?.sim_minutes ?? null, offOk: off?.correct, onOk: on?.correct }
  })

  return (
    <div className="px-3 md:px-4 pb-16">
      <header className="pt-14 pb-10 max-w-[760px] px-2 md:px-6">
        <h1 className="text-[34px] md:text-[44px] leading-[1.1] tracking-[-0.02em] font-normal text-balance">
          Every resolved alert leaves a rule behind, <span className="text-ink-3">and the next one starts closer to the fix.</span>
        </h1>
      </header>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <section className="rounded-2xl border border-line bg-sheet p-6 md:p-7">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-[15px] font-medium">Simulated minutes to root cause</h2>
            <Label>log search 3 · recall 1 · LLM turn 2 · last run per alert</Label>
          </div>
          <div className="flex gap-4 mt-4 font-mono text-[11px] text-ink-2">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-ink-3" />without memory</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-cobalt" />with Hindsight memory</span>
          </div>
          <div className="h-72 mt-4 -ml-2">
            <ResponsiveContainer>
              <BarChart data={rows} barGap={4} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontFamily: 'JetBrains Mono', fontSize: 11, fill: '#8a8781' }} />
                <YAxis tickLine={false} axisLine={false} width={32} tick={{ fontFamily: 'JetBrains Mono', fontSize: 11, fill: '#8a8781' }} />
                <Tooltip cursor={{ fill: 'rgb(20 20 20 / 0.04)' }}
                  contentStyle={{ background: '#fff', border: '1px solid #dcdad4', borderRadius: 8, fontFamily: 'JetBrains Mono', fontSize: 12 }} />
                <Bar dataKey="off" name="without memory" fill="#8a8781" radius={[3, 3, 0, 0]} maxBarSize={44} />
                <Bar dataKey="on" name="with memory" fill="#2446d8" radius={[3, 3, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 border-t border-line">
            {rows.map((r) => (
              <div key={r.id} className="pt-4 pr-4">
                <div className="font-mono text-[11px] text-ink-3">{r.id} · {r.service}</div>
                <div className="mt-2 flex items-end gap-2">
                  <Dot className="text-[30px] text-ink-3 tabular">{r.off ?? '--'}</Dot>
                  <span className="font-mono text-[11px] text-ink-3 pb-0.5">→</span>
                  <Dot className="text-[30px] text-cobalt tabular">{r.on ?? '--'}</Dot>
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-ink-3">
                  cause off {mark(r.offOk)} · on {mark(r.onOk)}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-ruled p-6 md:p-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-medium">Runbook rules written by reflect</h2>
            <Label>{rules.length} learned</Label>
          </div>
          <p className="mt-2 text-sm leading-6 text-ink-2">
            After each resolve, Hindsight reflects over the whole team bank and returns one structured rule. It is retained with a rule tag and recalled on the next alert.
          </p>
          <div className="mt-6 grid gap-5">
            {rules.length === 0 && <Note>resolve an alert to write the first rule</Note>}
            {rules.map((r, i) => (
              <article key={r.id}
                className={cx('relative rounded-[4px] px-4 pt-5 pb-4 shadow-[2px_2px_0_var(--color-ink)]', NOTE_COLORS[i % NOTE_COLORS.length], r.id === newRuleId && 'ping-once')}
                style={{ transform: `rotate(${i % 2 ? 0.6 : -0.6}deg)` }}>
                <Tape className="-top-2 left-1/2 -translate-x-1/2" color="rgb(255 255 255 / 0.65)" angle={i % 2 ? 4 : -4} />
                <p className="text-[15px] leading-6 text-ink">{r.text}</p>
                {r.first_signal_to_check && <p className="mt-2 text-sm leading-5 text-ink-2">First signal: {r.first_signal_to_check}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Sticker color="paper">from {r.source_incident_id}</Sticker>
                  {r.applies_to_services.map((s) => <span key={s} className="font-mono text-[11px] text-ink-2">{s}</span>)}
                  {r.confidence && <span className="ml-auto font-mono text-[11px] text-ink-2">{r.confidence} confidence</span>}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

const mark = (v) => (v === true ? 'right' : v === false ? 'missed' : '-')
