import { Button, Dot, Logo, Note, Pill, icons } from '../ui'

/* Flow diagram: alert and logs come in on the left, memory calls go out on the right.
   Nodes light up with what the app is doing right now (phase). */
const LINES = {
  inTop: 'M0 50 H330 C385 50 392 72 436 104',
  inBottom: 'M0 210 H330 C385 210 392 188 436 156',
  outTop: 'M1000 50 H670 C615 50 608 72 564 104',
  outBottom: 'M1000 210 H670 C615 210 608 188 564 156',
}

export default function Hero({ phase, onRun, runLabel, busy, backend }) {
  const triage = phase === 'triage'
  const learn = phase === 'resolve'
  return (
    <section className="relative px-4 pt-14 pb-12 md:pt-20 md:pb-16">
      <Dot as="h1" className="block text-center text-[52px] sm:text-[72px] md:text-[88px] text-ink">RECALL<Period /> FIX<Period /></Dot>

      <div className="relative mx-auto max-w-[1000px] h-[260px] mt-6 hidden md:block" aria-hidden="true">
        <svg viewBox="0 0 1000 260" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          {Object.entries(LINES).map(([k, d]) => {
            const live = (triage && (k === 'inTop' || k === 'inBottom' || k === 'outTop')) || (learn && k === 'outBottom')
            return (
              <path key={k} d={d} fill="none" vectorEffect="non-scaling-stroke"
                stroke={live ? 'var(--color-ink)' : 'var(--color-line)'} strokeWidth="1"
                className={live ? 'flow' : ''} />
            )
          })}
        </svg>
        <Node x={7} y={50} dot />
        <Node x={19} y={50}><Pill active={triage}>alert</Pill></Node>
        <Node x={29} y={50}><Pill active={triage}>logs</Pill></Node>
        <Node x={35} y={50} dot />
        <Node x={20} y={210}><Pill active={triage}>error signatures</Pill></Node>
        <Node x={35} y={210} dot />

        <Node x={65} y={50} dot />
        <Node x={79} y={50}><Pill tone="cobalt" active={triage}>recall</Pill></Node>
        <Node x={93} y={50} dot />
        <Node x={65} y={210} dot />
        <Node x={74} y={210}><Pill tone="leaf" active={learn}>retain</Pill></Node>
        <Node x={83} y={210}><Pill tone="rose" active={learn}>reflect</Pill></Node>
        <Node x={92} y={210}><Pill tone="rose" active={learn}>rule</Pill></Node>

        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 p-3 rounded-[28px] bg-line-soft border border-line">
          <div className="grid place-items-center w-[124px] h-[124px] rounded-[20px] bg-sheet border border-line shadow-[0_1px_0_rgb(255_255_255)_inset]">
            <Logo size={64} />
          </div>
        </div>
        <div className="absolute left-1/2 top-[calc(50%+92px)] -translate-x-1/2 font-mono text-[11px] text-ink-3 whitespace-nowrap">
          {backend === 'hindsight' ? 'Hindsight memory bank' : 'offline memory stand-in'}
        </div>
      </div>

      <Dot as="div" className="block text-center text-[52px] sm:text-[72px] md:text-[88px] text-ink mt-4 md:mt-6">LEARN<Period /></Dot>

      <p className="mx-auto mt-8 max-w-[520px] text-center text-[15px] leading-6 text-ink-2 text-balance">
        Precedent reads a login or SSO alert, recalls how your team fixed the same failure before,
        and writes down what it learned for the next one.
      </p>
      <div className="mt-8 flex items-center justify-center gap-4">
        <Button onClick={onRun} disabled={busy} icon={icons.play} className="h-11 pl-2 pr-5 text-[15px]">
          {runLabel}
        </Button>
        <div className="hidden sm:block"><Note arrow="left">with and without memory</Note></div>
      </div>
    </section>
  )
}

/* Doto's full stop is a cross; draw a single round dot instead. */
function Period() {
  return <span aria-hidden="true" className="inline-block align-baseline w-[0.1em] h-[0.1em] ml-[0.08em] rounded-full bg-current" />
}

function Node({ x, y, dot, children }) {
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${(y / 260) * 100}%` }}>
      {dot ? <span className="block w-[7px] h-[7px] rounded-full bg-ink" /> : children}
    </div>
  )
}
