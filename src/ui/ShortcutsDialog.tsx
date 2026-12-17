import type { RefObject } from 'react'
import { Icon } from './Icon'

const sections = [
  ['Watch', [['Space / T', 'Start or stop'], ['R', 'Reset or fly back'], ['W', 'Wind mainspring'], ['C', 'Cycle crown position'], ['↑ / ↓', 'Turn focused crown']]],
  ['Camera', [['S', 'Studio'], ['D', 'Dial'], ['L', 'Escapement'], ['K', 'Toggle cutaway'], ['F', 'Caseback'], ['E', 'Explode']]],
  ['Studio', [['1 – 5', 'Simulation speed'], ['N', 'Night lume'], ['M', 'Sound'], ['H', 'Clean view'], ['Esc', 'Close or return'], ['?', 'Shortcuts']]],
] as const

export function ShortcutsDialog({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  return <dialog aria-labelledby="shortcut-title" ref={dialogRef} onClick={e => {
    if (e.target === e.currentTarget) e.currentTarget.close()
  }}>
    <div className="dialog-body">
      <div className="dialog-heading">
        <h2 id="shortcut-title">Keyboard shortcuts</h2>
        <button aria-label="Close shortcuts" className="round" type="button" onClick={() => dialogRef.current?.close()}><Icon name="close" size={21}/></button>
      </div>
      <div className="bindings">
        {sections.map(([name, entries]) => <section key={name}><h3>{name}</h3>
          {entries.map(([key, text]) => <div key={key}><kbd>{key}</kbd><span>{text}</span></div>)}
        </section>)}
      </div>
      <p>Drag to orbit, right-drag to pan, and scroll or pinch to zoom. Double-click a part to focus.
        With the watch focused, use arrow keys to orbit and + or − to zoom.</p>
      <p>Click the crown to switch between winding, date and time. Drag vertically or scroll over it to turn.
        The upper pusher starts and stops timing. The lower pusher resets or flies back.</p>
    </div>
  </dialog>
}
