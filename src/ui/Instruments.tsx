import { useEffect, useState, type RefObject } from 'react'
import { formatChrono, formatClock } from '../engine/caliberEngine'
import type { CaliberState } from '../engine/types'
import type { Instrument } from '../instrument'
import { CROWN_PARTS, PARTS, type Part } from '../studio/parts'
import { Icon } from './Icon'
import { Waveform } from './Waveform'

interface Props {
  instrument: Instrument
  expanded: boolean
  toggle: () => void
  trigger: RefObject<HTMLButtonElement | null>
  part?: Part
}
const snapshot = (s: CaliberState) => ({
  amp: Math.round(s.amplitude), reserve: s.powerReserveHours.toFixed(1), elapsed: formatChrono(s.chrono),
  status: s.crown === 2 ? 'Hacked' : !s.powerReserveHours ? 'Stopped' : s.paused ? 'Paused' : '',
  clock: formatClock(s.time), day: s.date,
})

export function Instruments({ instrument, expanded, toggle, trigger, part }: Props) {
  const [readout, setReadout] = useState(() => snapshot(instrument.state))
  useEffect(() => {
    let last = -1
    const read = (s: CaliberState) => {
      const next = snapshot(s)
      setReadout(old => old.elapsed === next.elapsed && old.reserve === next.reserve && old.status === next.status &&
        (!expanded || old.amp === next.amp && old.clock === next.clock && old.day === next.day) ? old : next)
    }
    read(instrument.state)
    const off = instrument.onFrame(s => {
      if (s.realTime - last >= .055) {
        last = s.realTime
        read(s)
      }
    })
    const events = instrument.onCommand(() => read(instrument.state))
    return () => { off(); events() }
  }, [instrument, expanded])
  const { chronoRunning, crown } = instrument.state
  const { reserve, elapsed, status, amp, clock, day } = readout
  const spec = PARTS[part ?? CROWN_PARTS[crown]]
  const turn = (detents: number) => instrument.send({ type: 'turn', detents })
  const choose = (position: number) => {
    const steps = (position + 3 - crown) % 3
    for (let i = 0; i < steps; ++i) instrument.send({ type: 'crown' })
  }

  return <aside aria-label="Calibre instruments" className={'instruments' + (expanded ? ' expanded' : '')}>
    <button ref={trigger} type="button" className="summary" aria-expanded={expanded}
      aria-controls="timing" onClick={toggle}>
      <Icon name="signal" size={19}/>
      <span className="sr">Instruments </span>
      <span>{status || '28,800 vph'}</span><i/><span>{reserve} h</span><i/>
      <span className={chronoRunning ? 'timing' : ''}>{elapsed}</span><Icon name={expanded ? 'down' : 'up'} size={14}/>
    </button>
    <div id="timing" hidden={!expanded}>
      {expanded && <>
        <div className="instrument-title"><h2>Timegrapher</h2><span>{amp}°</span></div>
        <Waveform instrument={instrument}/>
        <div className="instrument-row"><span>Reserve</span>
          <meter aria-label="Power reserve in hours" value={Number(reserve)} min="0" max="48"/>
          <span>{reserve} h</span></div>
        <div className="instrument-title"><h2>Chronograph</h2>
          <output role="timer" aria-label="Chronograph elapsed time">{elapsed}</output>
        </div>
        <div className="push-buttons">
          <button type="button" onClick={() => instrument.send({ type: 'chrono' })}>
            <Icon name={chronoRunning ? 'stop' : 'play'} size={14}/>{chronoRunning ? 'Stop' : 'Start'}
          </button>
          <button type="button" onClick={() => instrument.send({ type: 'reset' })}>
            <Icon name="reset" size={15}/>{chronoRunning ? 'Flyback' : 'Reset'}
          </button>
        </div>
        <div className="instrument-title"><h2>Crown</h2><span className="time" aria-label="Watch time and day">{clock} · {day}</span></div>
        <div className="positions" role="group" aria-label="Crown position"
          onKeyDown={e => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              turn(e.key === 'ArrowUp' ? 1 : -1)
            }
          }}>
          {['Wind', 'Date', 'Time'].map((name, i) => <button type="button" key={name} aria-pressed={crown === i}
            aria-label={'Crown position ' + i + ' ' + name} onClick={() => choose(i)}>{i} · {name}</button>)}
        </div>
        <div className="turn">
          <button type="button" onClick={() => turn(-1)} aria-label="Turn crown back">−</button>
          <button type="button" onClick={() => instrument.send({ type: 'wind' })}>Wind</button>
          <button type="button" onClick={() => turn(1)} aria-label="Turn crown forward">+</button>
        </div>
        <div className="part-spec">
          <strong>{spec.title}</strong><span>{spec.value}</span><p>{spec.detail}</p>
        </div>
      </>}
    </div>
  </aside>
}
