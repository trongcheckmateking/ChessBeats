const ICONS = new Set(['👏', '🔥', '😮', '😂', '❤️', '🎵', '🤝', '😭'])

export default function ReactionIcon({ emoji, size = 24 }) {
  const glyph = ICONS.has(emoji) ? emoji : '👏'
  return <span
    aria-hidden="true"
    className="reaction-icon"
    style={{ display: 'inline-grid', placeItems: 'center', width: size, height: size, fontSize: size * 0.82, lineHeight: 1, filter: 'drop-shadow(0 1px 1px rgba(0,0,0,.25))' }}
  >{glyph}</span>
}
