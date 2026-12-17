import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import IncidentPane from './components/IncidentPane'
import TriageCard from './components/TriageCard'
import MemoryPanel from './components/MemoryPanel'
import ResolveDialog from './components/ResolveDialog'
import LearningView from './components/LearningView'

const MODES = [
  { id: 'compare', label: 'Compare' },
  { id: 'on', label: 'Memory on' },
  { id: 'off', label: 'Memory off' },
]

export default function App() {
  const [health, setHealth] = useState(null)
  const [incidents, setIncidents] = useState([])
  const [selected, setSelected] = useState('L1')
  const [incident, setIncident] = useState(null)
  const [mode, setMode] = useState('compare')
  const [results, setResults] = useState({}) // { [incidentId]: { on, off } }
  const [events, setEvents] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState('triage')
  const [resolving, setResolving] = useState(false)
  const [newRuleId, setNewRuleId] = useState(null)

  const refresh = useCallback(async () => {
    const [inc, ev] = await Promise.all([api.incidents(), api.timeline()])
    setIncidents(inc)
    setEvents(ev)
  }, [])

  useEffect(() => {
    api.health().then(setHealth).catch((e) => setError(`Backend not reachable: ${e.message}`))
    refresh().catch(() => {})
  }, [refresh])

  useEffect(() => {
    setIncident(null)
    api.incident(selected).then(setIncident).catch((e) => setError(e.message))
  }, [selected])

  async function run() {
    setError('')
    setBusy(mode === 'compare' ? 'Running both agents on the same alert…' : `Running triage with memory ${mode}…`)
    try {
      const prev = results[selected] || {}
      if (mode === 'compare') {
        const r = await api.compare(selected)
        setResults({ ...results, [selected]: r })
      } else {
        const r = await api.triage(selected, mode)
        setResults({ ...results, [selected]: { ...prev, [mode]: r } })
      }
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  async function reset() {
    if (!window.confirm('Clear both memory banks and reload the 10 seed incidents?')) return
    setError('')
    setBusy('Resetting memory banks and seeding past incidents (this can take a minute on Hindsight Cloud)…')
    try {
      await api.reset()
      setResults({})
      await refresh()
      setIncident(await api.incident(selected))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  async function onResolved(res) {
    setResolving(false)
    setNewRuleId(res.rule.id)
    await refresh()
    setIncident(await api.incident(selected))
  }

  const r = results[selected] || {}
  const evidence = [...(r.on?.evidence_lines || []), ...(r.off?.evidence_lines || [])]
  const columns = mode === 'compare' ? ['off', 'on'] : [mode]
  const resolveDefault = r.on || r.off

  return (
    <div className="h-screen flex flex-col">
      <header className="flex items-center gap-4 px-5 py-3 border-b border-slate-800 bg-slate-900/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-violet-600 grid place-items-center font-bold">P</div>
          <div>
            <div className="font-semibold leading-tight">Precedent</div>
            <div className="text-xs text-slate-400 leading-tight">On-call memory for login and SSO outages</div>
          </div>
        </div>
        <nav className="flex gap-1 ml-6">
          {['triage', 'learning'].map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-md text-sm capitalize ${tab === t ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}>
              {t === 'learning' ? 'Learning curve' : 'Triage'}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs">
          {health && (
            <span className={`px-2 py-1 rounded-md border ${health.memory_backend === 'hindsight' ? 'border-emerald-700 text-emerald-300' : 'border-amber-700 text-amber-300'}`}>
              Memory: {health.memory_backend === 'hindsight' ? 'Hindsight' : 'local stand-in (offline)'}
            </span>
          )}
          {health && !health.llm_configured && <span className="px-2 py-1 rounded-md border border-red-700 text-red-300">GROQ_API_KEY missing</span>}
          <button onClick={reset} disabled={!!busy} className="px-3 py-1.5 rounded-md border border-slate-700 hover:bg-slate-800 disabled:opacity-50">
            Reset demo
          </button>
        </div>
      </header>

      {error && <div className="px-5 py-2 bg-red-950 text-red-200 text-sm border-b border-red-900">{error}</div>}
      {busy && <div className="px-5 py-2 bg-violet-950 text-violet-200 text-sm border-b border-violet-900 animate-pulse">{busy}</div>}

      {tab === 'learning' ? (
        <LearningView incidents={incidents} newRuleId={newRuleId} />
      ) : (
        <main className="flex-1 grid grid-cols-[340px_1fr_360px] min-h-0">
          <IncidentPane incidents={incidents} selected={selected} onSelect={setSelected} incident={incident} evidence={evidence} />

          <section className="flex flex-col min-h-0 border-x border-slate-800">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800">
              <div className="flex rounded-lg border border-slate-700 overflow-hidden">
                {MODES.map((m) => (
                  <button key={m.id} onClick={() => setMode(m.id)}
                    className={`px-3 py-1.5 text-sm ${mode === m.id ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
                    {m.label}
                  </button>
                ))}
              </div>
              <button onClick={run} disabled={!!busy || !incident}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium disabled:opacity-50">
                Triage {selected}
              </button>
              <button onClick={() => setResolving(true)} disabled={!!busy || !resolveDefault}
                className="ml-auto px-4 py-1.5 rounded-lg border border-emerald-700 text-emerald-300 hover:bg-emerald-950 text-sm disabled:opacity-40">
                Resolve and learn
              </button>
            </div>
            <div className={`flex-1 overflow-auto p-4 grid gap-4 ${columns.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {columns.map((c) => <TriageCard key={c} mode={c} result={r[c]} />)}
            </div>
          </section>

          <MemoryPanel events={events} />
        </main>
      )}

      {resolving && (
        <ResolveDialog incidentId={selected} triage={resolveDefault} onClose={() => setResolving(false)} onDone={onResolved} />
      )}
    </div>
  )
}
