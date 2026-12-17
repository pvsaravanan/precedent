import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'

export default function LearningView({ incidents, newRuleId }) {
  const [metrics, setMetrics] = useState([])
  const [rules, setRules] = useState([])

  useEffect(() => {
    api.metrics().then(setMetrics).catch(() => {})
    api.rules().then(setRules).catch(() => {})
  }, [])

  const data = incidents.map((i) => {
    const on = metrics.find((m) => m.incident_id === i.id && m.mode === 'on')
    const off = metrics.find((m) => m.incident_id === i.id && m.mode === 'off')
    return { name: `${i.id} ${i.service}`, 'Memory off': off?.sim_minutes ?? null, 'Memory on': on?.sim_minutes ?? null,
      offOk: off?.correct, onOk: on?.correct }
  })

  return (
    <main className="flex-1 overflow-auto p-6 grid grid-cols-[1fr_420px] gap-6">
      <section className="rounded-xl border border-slate-800 p-5">
        <div className="font-medium">Simulated minutes to root cause, per alert</div>
        <p className="text-xs text-slate-400 mt-1">Fixed cost per agent step: log search 3 min, recall 1 min, LLM turn 2 min. Last recorded run for each alert and mode, on synthetic data.</p>
        <div className="h-80 mt-4">
          <ResponsiveContainer>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
              <Legend />
              <Bar dataKey="Memory off" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Memory on" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <table className="w-full text-sm mt-4">
          <thead className="text-xs text-slate-500 text-left"><tr><th className="py-1">Alert</th><th>Off: minutes / cause</th><th>On: minutes / cause</th></tr></thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.name} className="border-t border-slate-800">
                <td className="py-1.5">{d.name}</td>
                <td>{d['Memory off'] ?? '-'} {d.offOk === true ? '✓' : d.offOk === false ? '✗' : ''}</td>
                <td>{d['Memory on'] ?? '-'} {d.onOk === true ? '✓' : d.onOk === false ? '✗' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="rounded-xl border border-slate-800 p-5">
        <div className="font-medium">Runbook rules written by reflect</div>
        <p className="text-xs text-slate-400 mt-1">Each resolved alert makes Hindsight reflect over the whole team bank and return one structured rule, which is retained and recalled on the next alert.</p>
        <div className="mt-4 space-y-3">
          {rules.length === 0 && <div className="text-sm text-slate-500">No rules yet. Resolve an alert to write the first one.</div>}
          {rules.map((r) => (
            <div key={r.id} className={`rounded-lg border border-fuchsia-900 bg-fuchsia-950/30 p-3 ${r.id === newRuleId ? 'flash' : ''}`}>
              <div className="text-sm">{r.text}</div>
              {r.first_signal_to_check && <div className="text-xs text-slate-400 mt-1">First signal: {r.first_signal_to_check}</div>}
              <div className="text-[11px] text-slate-500 mt-1 mono">
                from {r.source_incident_id} · applies to {r.applies_to_services.join(', ')}{r.confidence ? ` · ${r.confidence} confidence` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
