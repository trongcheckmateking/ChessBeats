// Decorative chess knight for the quick play button.
export default function KnightArt() {
  return (
    <svg className="knight-art" viewBox="0 0 200 140" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="horse-body" x2=".75" y2="1">
          <stop stopColor="#fffde5" />
          <stop offset=".48" stopColor="#f3f5de" />
          <stop offset="1" stopColor="#a6c49b" />
        </linearGradient>
        <linearGradient id="horse-side" x1=".1" y1="0" x2=".75" y2="1">
          <stop stopColor="#a0c384" />
          <stop offset="1" stopColor="#68875f" />
        </linearGradient>
        <pattern
          id="cb-checker"
          width="48"
          height="48"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-14)"
        >
          <path fill="#042705" d="M0 0h24v24H0zM24 24h24v24H24z" />
        </pattern>
      </defs>
      <circle cx="120" cy="74" r="68" fill="#f6ffd8" opacity=".23" />
      <path fill="url(#cb-checker)" opacity=".10" d="M50-4h151v159H-3z" />
      <g stroke="#fffbd5" strokeWidth="2.4" strokeLinecap="round">
        <path d="M48 30v11m-5-5h10m117 38v8m-4-4h8" />
      </g>
      <g stroke="#2c4929" strokeWidth="2.7" strokeLinejoin="round">
        <path fill="url(#horse-side)" d="M109 23q35-3 53 25l-7 1q14 13 15 36l-6-2q7 19-1 36l-52-7Z" />
        <path
          fill="url(#horse-body)"
          d="M78 111c0-27 27-28 30-54l-9 11-15 2-13 11-12-3-5-12 14-19 7-17 18-6 9-19 7 17c29 8 42 36 42 89Z"
        />
        <path fill="url(#horse-side)" stroke="none" d="M82 109c1-19 32-26 32-52 8 23-6 36-14 42h38l11 10Z" />
        <path d="m82 42 11-4-7 8-5-1Zm-18 25 4-4" fill="#2c4929" strokeLinecap="round" />
        <path
          d="m70 74 11-9q14 1 23-10m18-17q17 17 18 44"
          stroke="#628259"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path fill="url(#horse-body)" d="M73 109q0-3 4-3h75q6 2 2 10l10 10v9H64v-9l11-10Z" />
        <path fill="#80996a" d="M75 116h79l4 5H70z" />
      </g>
    </svg>
  )
}
