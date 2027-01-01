const paths = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3Z',
  world: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2c6 5 6 15 0 20-6-5-6-15 0-20',
  play: 'M4 4h16v16H4zM4 12h16M12 4v16M5 5h6v6H5zm8 8h6v6h-6z',
  learn: 'M12 6C9 4 6 3.5 2 4v15c4-.5 7 0 10 2 3-2 6-2.5 10-2V4c-4-.5-7 0-10 2v15',
  review: 'M20 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM18 16l4 5M8 12l3-4 2 3 3-4',
  music: 'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  history: 'M3 11a9 9 0 1 1 1 5M3 4v7h6M12 7v5l4 2',
  stats: 'M3 20h18M5 16v-5M12 16V4M19 16V8',
  lab: 'M8 3h8M10 3v6l-6 9q-2 3 2 3h12q4 0 2-3l-6-9V3M8 14h8',
  more: 'M4 12h.2m7.7 0h.2m7.7 0h.2',
  palette:
    'M12 2C6.5 2 2 6 2 12a10 10 0 0 0 10 10c3 0 4-2 3-4s0-3 2-3c3 0 5-2 5-5 0-5-5-8-10-8ZM7 11h.6M10 7h.6m4.4 0h.6m2 3h.6M8 15h.6',
  arrow: 'm9 5 7 7-7 7',
  next: 'M4 12h16m-6-6 6 6-6 6',
  bot: 'M12 3v4M9.5 3h5M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2ZM8 12v2m8-2v2M1 12v3m22-3v3',
  people:
    'M15 21v-2c0-5-13-5-13 0v2M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7m1 3c3 0 5 2 5 4v2',
  check: 'm5 13 5 5L20 6',
  flip: 'M20 7H4l4-4M4 17h16l-4 4',
  bulb: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 4h4',
  bookmark: 'M5 4q0-1 1-1h12q1 0 1 1v17l-7-4-7 4Z',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  fire: 'M12 2c0 5-6 6-4 11-2 0-3-2-3-3-4 8 2 12 7 12S23 18 19 9c-.5 2-1.5 3-2.5 3 .4-5-2-8-4.5-10Z',
  goal: 'M21 11a9 9 0 1 1-8-8M16 12a4 4 0 1 1-4-4m0 4 8-9m-4 1v4h4',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M6 18 18 6',
  puzzle: 'M3 3h6a3 3 0 1 0 6 0h6v6a3 3 0 1 0 0 6v6h-6a3 3 0 1 0-6 0H3v-6a3 3 0 1 0 0-6Z',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
}
export default function ActionIcon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'fire' || name === 'bolt' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'more' ? 3.8 : 1.9}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Emblem({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#a7da66" />
      <path d="M9 34v-3q0-6 12-13l-10 4-4-5 8-8 6-1 5-5 1 6c7 5 8 12 7 22H23l2-8-6 8H9" fill="#1b2c17" />
      <path
        d="M16 14h2m8 18v-4m4 4v-9m4 9V19"
        fill="none"
        stroke="#a7da66"
        strokeLinecap="round"
        strokeWidth="2.3"
      />
      <path d="M9 35h25" stroke="#1b2c17" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
