import { BANDS, EDITIONS, type Band, type Edition, type StudioState } from '../studio/options'
import { Icon, type IconName } from './Icon'

interface Props {
  state: StudioState
  update: (v: Partial<StudioState>) => void
  sound: boolean
  night: () => void
  audio: () => void
  clean: () => void
  help: () => void
}

function Tool({ label, action, icon, active, shortcut }: {
  label: string; action: () => void; icon: IconName; active?: boolean; shortcut: string
}) {
  return <button type="button" className="round" onClick={action} title={label + ' (' + shortcut + ')'}
    aria-pressed={active} aria-label={label}>
    <Icon name={icon} size={19}/>
  </button>
}

export function Header({ state, update, sound, night, audio, clean, help }: Props) {
  return <header>
    <h1><svg className="maker" aria-hidden="true" viewBox="0 0 40 24" width="36" height="22">
      <path fill="currentColor" d="M0 21 11 2l7 12 7-12 11 19h-5l-6-11-7 12-7-12-6 11zM37 5h3v14h-3z"/>
    </svg><span>CALIBRE <em>01</em></span></h1>
    <div className="selection">
      <label className="choice edition">
        <span className="swatch" aria-hidden="true"/>
        <select aria-label="Edition" value={state.edition} onChange={e => update({ edition: Number(e.target.value) as Edition })}>
          {EDITIONS.map((name, i) => <option key={name} value={i}>{name}</option>)}
        </select>
        <Icon name="down" size={14}/>
      </label>
      <label className="choice band">
        <Icon name={state.band === 'Leather' ? 'leather' : state.band === 'Head' ? 'dial' : 'links'} size={17}/>
        <select aria-label="Strap" value={state.band} onChange={e => update({ band: e.target.value as Band })}>
          {BANDS.map(name => <option key={name}>{name}</option>)}
        </select>
        <Icon name="down" size={14}/>
      </label>
    </div>
    <div className="tools">
      <Tool icon={state.night ? 'sun' : 'moon'} label="Night lume" action={night} active={state.night} shortcut="N"/>
      <Tool icon={sound ? 'sound' : 'mute'} label="Sound" action={audio} active={sound} shortcut="M"/>
      <Tool icon="hide" label="Clean view" action={clean} shortcut="H"/>
      <Tool icon="help" label="Shortcuts" action={help} shortcut="?"/>
    </div>
  </header>
}
