import { type CSSProperties } from 'react'
import { SPEEDS, type Speed } from '../engine/types'
import type { Instrument } from '../instrument'
import { VIEWS, type StudioState, type View } from '../studio/options'
import { Icon } from './Icon'

interface Props {
  state: StudioState
  update: (value: Partial<StudioState>) => void
  instrument: Instrument
  view: (name: View) => void
}

function Slider({ name, value, set }: { name: string; value: number; set: (t: number) => void }) {
  const val = Math.round(100 * value)
  return <label className="slider" style={{ '--amount': val + '%' } as CSSProperties}>
    <span>{name}<small>{val}%</small></span>
    <input type="range" min="0" max="100" step="1" value={val} aria-label={name}
      aria-valuetext={val + '%'} onChange={e => set(Number(e.target.value) / 100)}/>
  </label>
}

export function Dock({ state, update, instrument, view }: Props) {
  const s = instrument.state
  const paused = s.paused
  return <footer>
    <div className="guidance" aria-hidden="true">
      <Icon name="orbit" size={17}/><span>Drag to orbit</span><i/><span>Scroll to zoom</span>
    </div>
    <div className="dock">
      <nav aria-label="Camera presets">
        {VIEWS.map(name => <button type="button" key={name} onClick={() => view(name)} aria-pressed={state.view === name}>
          {name}
        </button>)}
      </nav>
      <div className="sliders">
        <Slider name="Dial cutaway" value={state.cut} set={cut => update({ cut })}/>
        <Slider name="Explode" value={state.explode} set={explode => update({ explode })}/>
      </div>
      <div className="playback">
        <label className="choice speed">
          <select aria-label="Speed" value={s.speed}
            onChange={e => instrument.send({ type: 'speed', speed: Number(e.target.value) as Speed })}>
            {SPEEDS.map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
          <Icon name="down" size={13}/>
        </label>
        <button type="button" className="round" onClick={() => instrument.send({ type: 'pause' })}
          aria-label={paused ? 'Resume' : 'Pause'} title={paused ? 'Resume' : 'Pause'}>
          <Icon name={paused ? 'play' : 'pause'} size={16}/>
        </button>
        <button type="button" className="sync" title="Sync time" aria-label="Sync time"
          onClick={() => instrument.send({ type: 'sync', now: new Date() })}>
          <Icon name="sync" size={16}/><span>Sync time</span>
        </button>
      </div>
    </div>
  </footer>
}
