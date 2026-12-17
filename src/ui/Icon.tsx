const paths = {
  links: 'M7 2h10l1 4H6zM6 18h12l-1 4H7zM4 8h16v8H4zM9 8v8m6-8v8',
  leather: 'M7 2h10l1 9-1 11H7L6 11zM9 5v2m0 3v2m0 3v2m6-12v2m0 3v2m0 3v2',
  orbit: 'M21 11c0 4-5 8-10 8S2 16 2 12 7 5 13 5c3 0 6 1 8 4m0-5v5h-5M12 9v6m-3-3h6',
  up: 'm6 15 6-6 6 6',
  sound: 'M3 9h4l5-4v14l-5-4H3z M15.5 8.5a5 5 0 0 1 0 7 M18.5 5.5a9 9 0 0 1 0 13',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  moon: 'M20.8 14.4A9.2 9.2 0 0 1 9.6 3.2 9.2 9.2 0 1 0 20.8 14.4Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  hide: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  show: 'M8 4v5H3m18 0h-5V4M3 15h5v5m8 0v-5h5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.25c-1.6 1.1-2 1.6-2 2.8M12 17.4v.1',
  close: 'M6 6l12 12M18 6 6 18',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  check: 'm4 12 5 5L20 6',
  play: 'M6.5 4.5 19 12 6.5 19.5Z',
  stop: 'M6 6h12v12H6z',
  pause: 'M7.5 5.5v13M16.5 5.5v13',
  reset: 'M4 5v5h5M4 10a8 8 0 1 1 1 7',
  sync: 'M21 10a9 9 0 0 0-15-4L3 9m0-5v5h5M3 14a9 9 0 0 0 15 4l3-3m0 5v-5h-5',
  signal: 'M2 12h4l3-8 5 16 3-10 2 2h3',
  inspection: 'M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 2h4m-2 0v3m6 3 2-2m-8 8 3-4',
  dial: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 5v1m0 12v1m-7-7h1m12 0h1M8 9.5l4 2.5 3.5-4',
  loupe: 'M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM15.5 15.5l6 6M7 10h6m-3-3v6',
  cutaway: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 2.5v19M12 9l4.5-4.5M12 14.5 20 6.5M12 20l9.5-9.5M16 21l5-5',
  exploded: 'm12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  caseback: 'M9.2 5.1 10 2h4l.8 3.1 1.7.9 3.1-.8 2 3.5-2.2 2.2v2.2l2.2 2.2-2 3.5-3.1-.8-1.7.9L14 22h-4l-.8-3.1-1.7-.9-3.1.8-2-3.5 2.2-2.2v-2.2L2.4 8.7l2-3.5 3.1.8zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  speed: 'M3 18a10 10 0 1 1 18 0M12 14l5-6M5 12l1 .3M8 7l.6 1M12 5v1',
  focus: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM2 12h5m10 0h5M12 2v5m0 10v5M12 12h.01',
}

export type IconName = keyof typeof paths
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'pause' ? 3.5 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} fill={name === 'play' || name === 'stop' ? 'currentColor' : 'none'}/>
  </svg>
}

export function Hallmark() {
  return <svg className="hallmark" viewBox="0 0 40 40" width="36" height="36" fill="none" aria-hidden="true">
    <g stroke="currentColor">
      {Array.from({ length: 36 }, (_, i) => <path key={i} transform={'rotate(' + 10 * i + ' 20 20)'}
        strokeWidth={i % 3 === 0 ? 1.85 : 1.05} d={i % 3 === 0 ? 'M20 1v6' : 'M20 1.5v3.25'}/>)}
      <path d="M20 10v10l-6 5" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M20 20 31 9" strokeWidth="1.2" />
    </g>
    <circle cx="20" cy="20" r="2.35" fill="currentColor"/>
  </svg>
}
