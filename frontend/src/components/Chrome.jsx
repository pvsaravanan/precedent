import { useEffect, useState } from 'react'
import { Button, Dot, Logo, cx, icons } from '../ui'

export function NavBar({ tab, onTab, health, onReset, busy }) {
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    if (!confirming) return
    const t = setTimeout(() => setConfirming(false), 3500)
    return () => clearTimeout(t)
  }, [confirming])

  const live = health?.memory_backend === 'hindsight'
  return (
    <header className="sticky top-3 z-30 mx-3 md:mx-4">
      <div className="flex items-center gap-3 h-14 px-3 md:px-4 rounded-xl bg-card/95 backdrop-blur border border-line">
        <a href="#top" className="flex items-center gap-2.5 shrink-0" aria-label="Precedent home">
          <Logo size={28} />
          <span className="font-medium text-[15px] tracking-[-0.01em]">Precedent</span>
        </a>
        <nav className="flex items-center gap-1 mx-auto" aria-label="Views">
          {[['triage', 'Triage', 'Triage'], ['learning', 'Learning curve', 'Learning']].map(([id, label, short]) => (
            <button key={id} onClick={() => onTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cx('h-9 px-3 rounded-md text-sm transition-colors duration-150',
                tab === id ? 'text-ink bg-line-soft' : 'text-ink-2 hover:text-ink')}>
              <span className="hidden sm:inline">{label}</span><span className="sm:hidden">{short}</span>
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          {health && (
            <span className="hidden lg:inline-flex items-center gap-2 font-mono text-[11px] text-ink-2 mr-1">
              <span className={cx('w-1.5 h-1.5 rounded-full', live ? 'bg-leaf' : 'bg-sun')} />
              {live ? 'hindsight' : 'offline stand-in'}
              {!health.llm_configured && <span className="text-ember">· groq key missing</span>}
            </span>
          )}
          <Button variant="secondary" armed={confirming} disabled={!!busy} icon={icons.reset} className="max-sm:pr-1"
            onClick={() => { if (confirming) { setConfirming(false); onReset() } else setConfirming(true) }}>
            <span className="hidden sm:inline">{confirming ? 'Click again to reset' : 'Reset demo'}</span>
          </Button>
        </div>
      </div>
    </header>
  )
}

/* Before/after strip: the two numbers that matter, side by side. */
export function StatsStrip({ incident, result, onLearning }) {
  const off = result?.off
  const on = result?.on
  const saved = off && on ? off.sim_minutes - on.sim_minutes : null
  return (
    <section className="mx-3 md:mx-4 rounded-2xl bg-sheet border border-line grid md:grid-cols-[1fr_1fr_minmax(260px,0.8fr)] overflow-hidden">
      <Stat label="Without memory" tone="text-ink" run={off} incident={incident} />
      <Stat label="With Hindsight memory" tone="text-cobalt" run={on} incident={incident} divider />
      <div className="p-6 md:p-7 border-t md:border-t-0 md:border-l border-line flex flex-col justify-between gap-6">
        <p className="text-[15px] leading-6 text-ink-2">
          {saved === null
            ? 'Same alert, same model, same logs. The only difference is which memory bank the agent recalls from.'
            : saved > 0
              ? `Memory saved ${saved} simulated minutes on ${incident?.id}. Each agent step has a fixed cost: log search 3, recall 1, LLM turn 2.`
              : `No time saved on ${incident?.id} this run. Check what memory changed in the answer instead.`}
        </p>
        <Button variant="secondary" icon={icons.arrow} onClick={onLearning} className="self-start">See the learning curve</Button>
      </div>
    </section>
  )
}

function Stat({ label, tone, run, incident, divider }) {
  return (
    <div className={cx('p-6 md:p-7 flex flex-col justify-between gap-6 md:gap-10 md:min-h-[200px]', divider && 'border-t md:border-t-0 md:border-l border-line')}>
      <div className="flex items-center justify-between">
        <span className="font-pixel text-[12px] uppercase text-ink">{label}</span>
        <span className="font-mono text-[11px] text-ink-3">{incident?.id} · {incident?.service}</span>
      </div>
      <div>
        <div className="flex items-end gap-2">
          <Dot className={cx('text-[64px] tabular', run ? tone : 'text-line')}>{run ? run.sim_minutes : '00'}</Dot>
          <span className="font-mono text-xs text-ink-3 pb-2">min</span>
        </div>
        <div className="mt-2 text-sm text-ink-2">
          {run
            ? `${run.steps} agent steps · ${run.correct === null ? 'unscored' : run.correct ? 'right cause' : 'missed the labelled cause'}`
            : 'Simulated minutes to root cause'}
        </div>
      </div>
    </div>
  )
}
