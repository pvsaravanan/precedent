import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import Hero from './components/Hero'
import { NavBar, StatsStrip } from './components/Chrome'
import { AlertList, IncidentSheet } from './components/IncidentPane'
import TriageCard from './components/TriageCard'
import MemoryPanel from './components/MemoryPanel'
import ResolveDialog from './components/ResolveDialog'
import LearningView from './components/LearningView'
import { Button, Note, Segmented, icons } from './ui'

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
  const [loading, setLoading] = useState([]) // modes currently running
  const [events, setEvents] = useState([])
  const [freshId, setFreshId] = useState(Infinity)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState('triage')
  const [resolving, setResolving] = useState(false)
  const [phase, setPhase] = useState('idle')
  const [newRuleId, setNewRuleId] = useState(null)
  const workspace = useRef(null)

  function openTab(t) {
    setTab(t)
    window.scrollTo({ top: 0 })
  }

  const refresh = useCallback(async () => {
    const [inc, ev] = await Promise.all([api.incidents(), api.timeline()])
    setIncidents(inc)
    setEvents(ev)
    return ev
  }, [])

  useEffect(() => {
    api.health().then(setHealth).catch((e) => setError(`Backend not reachable: ${e.message}`))
    refresh().catch(() => {})
  }, [refresh])

  useEffect(() => {
    setIncident(null)
    api.incident(selected).then(setIncident).catch((e) => setError(e.message))
  }, [selected])

  const markFresh = () => setFreshId((events[0]?.id ?? 0) + 1)

  async function run() {
    setError('')
    markFresh()
    setPhase('triage')
    const modes = mode === 'compare' ? ['off', 'on'] : [mode]
    setLoading(modes)
    setBusy('triage')
    if (tab !== 'triage') setTab('triage')
    workspace.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    try {
      const prev = results[selected] || {}
      const r = mode === 'compare' ? await api.compare(selected) : { ...prev, [mode]: await api.triage(selected, mode) }
      setResults((all) => ({ ...all, [selected]: mode === 'compare' ? r : { ...prev, ...r } }))
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
      setLoading([])
      setPhase('idle')
    }
  }

  async function reset() {
    setError('')
    markFresh()
    setBusy('reset')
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
    setPhase('resolve')
    setTimeout(() => setPhase('idle'), 4000)
    await refresh()
    setIncident(await api.incident(selected))
  }

  const r = results[selected] || {}
  const evidence = [...(r.on?.evidence_lines || []), ...(r.off?.evidence_lines || [])]
  const columns = mode === 'compare' ? ['off', 'on'] : [mode]
  const resolveDefault = r.on || r.off

  return (
    <div id="top" className="min-h-screen bg-grid pt-3">
      <NavBar tab={tab} onTab={openTab} health={health} onReset={reset} busy={busy} />

      {(error || busy === 'reset') && (
        <div className="mx-3 md:mx-4 mt-3" role="status">
          {error && <div className="rounded-lg border border-ember/40 bg-card px-4 py-2.5 text-sm text-ember">{error}</div>}
          {busy === 'reset' && (
            <div className="rounded-lg border border-line bg-card px-4 py-2.5 font-mono text-xs text-ink-2">
              resetting both banks and seeding ten past incidents. On Hindsight Cloud this can take a minute
            </div>
          )}
        </div>
      )}

      {tab === 'learning' ? (
        <LearningView incidents={incidents} newRuleId={newRuleId} />
      ) : (
        <>
          <Hero phase={phase} onRun={run} runLabel={`Triage ${selected}`} busy={!!busy} backend={health?.memory_backend} />
          <StatsStrip incident={incident} result={r} onLearning={() => openTab('learning')} />

          <section ref={workspace} className="scroll-mt-20 px-3 md:px-4 pt-16 pb-16">
            <div className="flex flex-wrap items-end gap-x-10 gap-y-6 px-2 md:px-6 pb-10">
              <h2 className="max-w-[640px] text-[30px] md:text-[40px] leading-[1.12] tracking-[-0.02em] text-balance">
                Triage the alert, <span className="text-ink-3">then watch memory change the answer.</span>
              </h2>
              <p className="max-w-[320px] text-[15px] leading-6 text-ink-2 md:ml-auto">
                Pick a live alert, run both agents on it, then resolve it so the team bank learns a rule for the next one.
              </p>
            </div>

            <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)_340px] items-start">
              <div className="space-y-6">
                <AlertList incidents={incidents} selected={selected} onSelect={setSelected} />
                <IncidentSheet incident={incident} evidence={evidence} />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3 mb-5">
                  <Segmented label="Memory mode" options={MODES} value={mode} onChange={setMode} />
                  <Button onClick={run} disabled={!!busy || !incident} icon={icons.play}>Triage {selected}</Button>
                  <Button variant="secondary" icon={icons.check} onClick={() => setResolving(true)} disabled={!!busy || !resolveDefault} className="sm:ml-auto">
                    Resolve and learn
                  </Button>
                </div>
                {mode === 'compare' && (
                  <div className="mb-2 ml-1 hidden md:block">
                    <Note arrow="down">same alert, same model, same logs. only the memory bank changes</Note>
                  </div>
                )}
                <div className={columns.length === 2 ? 'grid gap-5 lg:grid-cols-2' : 'grid'}>
                  {columns.map((c) => <TriageCard key={c} mode={c} result={r[c]} loading={loading.includes(c)} />)}
                </div>
              </div>

              <MemoryPanel events={events} freshId={freshId} />
            </div>
          </section>
        </>
      )}

      <footer className="mx-3 md:mx-4 mb-4 px-2 md:px-6 py-6 border-t border-line flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] text-ink-3">
        <span>Precedent · memory by Hindsight · LLM via Groq</span>
        <span>all incidents, services and logs are synthetic</span>
      </footer>

      {resolving && (
        <ResolveDialog incidentId={selected} triage={resolveDefault} onClose={() => setResolving(false)} onDone={onResolved} />
      )}
    </div>
  )
}
