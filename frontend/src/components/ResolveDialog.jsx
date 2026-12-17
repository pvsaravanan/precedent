import { useState } from 'react'
import { api } from '../api'

export default function ResolveDialog({ incidentId, triage, onClose, onDone }) {
  const [rootCause, setRootCause] = useState(triage?.cause || '')
  const [fix, setFix] = useState(triage?.next_steps?.[0] || '')
  const [minutes, setMinutes] = useState(triage ? Math.max(1, triage.sim_minutes) : 15)
  const [ruledOut, setRuledOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(ev) {
    ev.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.resolve(incidentId, {
        root_cause: rootCause, fix, minutes: Number(minutes),
        ruled_out: ruledOut.split('\n').map((s) => s.trim()).filter(Boolean),
      })
      onDone(res)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 grid place-items-center z-10">
      <form onSubmit={submit} className="w-[560px] rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-3">
        <div className="font-medium">Resolve {incidentId} and teach the team bank</div>
        <p className="text-xs text-slate-400">Precedent retains this outcome in Hindsight, then calls reflect to write a runbook rule it will use on the next alert.</p>
        <Field label="Confirmed root cause">
          <textarea required minLength={3} value={rootCause} onChange={(e) => setRootCause(e.target.value)} rows={2} className="input" />
        </Field>
        <Field label="Fix applied">
          <textarea required minLength={3} value={fix} onChange={(e) => setFix(e.target.value)} rows={2} className="input" />
        </Field>
        <div className="grid grid-cols-[120px_1fr] gap-3">
          <Field label="Minutes to fix">
            <input type="number" min={1} required value={minutes} onChange={(e) => setMinutes(e.target.value)} className="input" />
          </Field>
          <Field label="Ruled out (one per line, optional)">
            <textarea value={ruledOut} onChange={(e) => setRuledOut(e.target.value)} rows={2} className="input" placeholder="IdP outage: status page green" />
          </Field>
        </div>
        {error && <div className="text-sm text-red-300">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-md text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
          <button disabled={busy} className="px-4 py-1.5 rounded-md text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50">
            {busy ? 'Retaining and reflecting…' : 'Resolve and learn'}
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block text-xs text-slate-400 space-y-1">
      <span>{label}</span>
      {children}
    </label>
  )
}
