import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { Button, Note, Tape, icons } from '../ui'

export default function ResolveDialog({ incidentId, triage, onClose, onDone }) {
  const [rootCause, setRootCause] = useState(triage?.cause || '')
  const [fix, setFix] = useState(triage?.next_steps?.[0] || '')
  const [minutes, setMinutes] = useState(triage ? Math.max(1, triage.sim_minutes) : 15)
  const [ruledOut, setRuledOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const first = useRef(null)

  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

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
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="resolve-title"
        className="relative w-full max-w-[580px] rounded-xl border border-ink bg-sheet p-6 shadow-[4px_4px_0_var(--color-ink)] rise">
        <Tape className="-top-2 left-10" />
        <Tape className="-top-2 right-10" angle={6} color="rgb(240 85 155 / 0.35)" />
        <div className="flex items-start gap-3">
          <div>
            <h2 id="resolve-title" className="font-pixel text-[18px] uppercase leading-6">Resolve {incidentId}</h2>
            <p className="mt-2 text-sm leading-5 text-ink-2">
              Precedent retains this outcome in the team bank, then asks Hindsight to reflect and write one runbook rule for the next alert.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ml-auto -mt-1 -mr-2 p-2 rounded-md text-ink-2 hover:text-ink hover:bg-line-soft">{icons.close}</button>
        </div>

        <div className="mt-5 space-y-4">
          <Field label="Confirmed root cause">
            <textarea ref={first} required minLength={3} value={rootCause} onChange={(e) => setRootCause(e.target.value)} rows={2} className="field resize-none" />
          </Field>
          <Field label="Fix applied">
            <textarea required minLength={3} value={fix} onChange={(e) => setFix(e.target.value)} rows={2} className="field resize-none" />
          </Field>
          <div className="grid grid-cols-[120px_1fr] gap-4">
            <Field label="Minutes to fix">
              <input type="number" min={1} required value={minutes} onChange={(e) => setMinutes(e.target.value)} className="field tabular" />
            </Field>
            <Field label="Ruled out, one per line">
              <textarea value={ruledOut} onChange={(e) => setRuledOut(e.target.value)} rows={2} className="field resize-none" placeholder="IdP outage: status page green" />
            </Field>
          </div>
        </div>

        {error && <div className="mt-4 text-sm text-ember">{error}</div>}
        <div className="mt-6 flex items-center gap-3">
          <Note>wrong guesses are remembered too</Note>
          <Button type="button" variant="quiet" onClick={onClose} className="ml-auto">Cancel</Button>
          <Button disabled={busy} icon={icons.check}>{busy ? 'Retaining and reflecting' : 'Resolve and learn'}</Button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block mb-1.5 font-mono text-[11px] text-ink-2">{label}</span>
      {children}
    </label>
  )
}
