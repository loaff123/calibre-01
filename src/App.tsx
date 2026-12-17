import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { SPEEDS } from './engine/types'
import { Instrument } from './instrument'
import { WatchStage } from './WatchStage'
import { initialStudio, type StudioState, type View } from './studio/options'
import type { Annotation } from './studio/interaction'
import { Header } from './ui/Header'
import { ShortcutsDialog } from './ui/ShortcutsDialog'
import { Dock } from './ui/Dock'
import { Instruments } from './ui/Instruments'
import { Icon } from './ui/Icon'

const viewKeys: Record<string, View> = { s: 'Studio', d: 'Dial', l: 'Escapement', f: 'Caseback', e: 'Explode' }

export function App() {
  const [instrument] = useState(() => new Instrument())
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const [studio, setStudio] = useState(initialStudio)
  const [clean, setClean] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [hover, inspect] = useState<Annotation | null>(null)
  const [audioError, setAudioError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => instrument.onCommand(refresh), [instrument])
  useEffect(() => instrument.start(), [instrument])

  const update = useCallback((value: Partial<StudioState>) => setStudio(s => ({ ...s, ...value })), [])
  const view = useCallback((name: View) => {
    inspect(null)
    setStudio(s => ({ ...s, view: name, shot: s.shot + 1, cut: 0, explode: Number(name === 'Explode') }))
  }, [])
  const toggleNight = useCallback(() => setStudio(s => ({ ...s, night: !s.night })), [])
  const toggleClean = useCallback(() => setClean(on => !on), [])
  const toggleAudio = useCallback(() => {
    setAudioError(false)
    void instrument.toggleSound().catch(() => setAudioError(true))
  }, [instrument])
  const help = useCallback(() => dialog.current?.showModal(), [])

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (dialog.current?.open || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return
      const target = event.target
      const key = event.key.toLowerCase()
      if (target instanceof Element && target.closest('textarea, [contenteditable]')) return
      if (key === ' ' && target instanceof Element && target.closest('button,select,input')) return
      if (event.repeat && key !== 'w') return
      if (/^[1-5]$/.test(key)) instrument.send({ type: 'speed', speed: SPEEDS[Number(key) - 1] })
      else if (Object.hasOwn(viewKeys, key)) view(viewKeys[key])
      else switch (key) {
        case ' ':
        case 't': instrument.send({ type: 'chrono' }); break
        case 'r': instrument.send({ type: 'reset' }); break
        case 'w': instrument.send({ type: 'wind' }); break
        case 'c': instrument.send({ type: 'crown' }); break
        case 'k':
          setStudio(s => ({ ...s, cut: s.cut >= .5 ? 0 : 1, explode: 0,
            ...(s.view === 'Caseback' || s.view === 'Explode' || s.view === 'Escapement'
              ? { view: 'Studio' as const, shot: s.shot + 1 } : {}) }))
          break
        case 'n': toggleNight(); break
        case 'm': toggleAudio(); break
        case 'h': toggleClean(); break
        case 'escape':
          if (clean) setClean(false)
          else if (drawer) { setDrawer(false); trigger.current?.focus() }
          else view('Studio')
          break
        case '?': help(); break
        default: return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [instrument, view, help, clean, drawer, toggleNight, toggleAudio, toggleClean])

  return <div className={'studio' + (studio.night ? ' night' : '') + (clean ? ' clean' : '')}
    data-edition={studio.edition} onClickCapture={e => {
      if (e.detail && e.target instanceof Element) e.target.closest('button')?.blur()
    }}>
    <WatchStage state={studio} instrument={instrument} inspect={inspect} selected={hover} clean={clean}/>
    {clean ? <button className="restore round" type="button" onClick={toggleClean} title="Show controls (H)" aria-label="Show controls">
      <Icon name="show" size={19}/></button> : <>
      <Header state={studio} update={update} sound={instrument.audible} night={toggleNight}
        audio={toggleAudio} clean={toggleClean} help={help}/>
      <Instruments instrument={instrument} expanded={drawer} toggle={() => setDrawer(v => !v)} part={hover?.part} trigger={trigger}/>
      <Dock state={studio} update={update} instrument={instrument} view={view}/>
    </>}
    {audioError && <p className="audio-error" role="alert">Audio is unavailable in this browser.</p>}
    <ShortcutsDialog dialogRef={dialog}/>
  </div>
}
