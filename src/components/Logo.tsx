// "Typing by Karan" logo: a keycap with the Hindi letter क and a typing cursor.
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lg-cap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b84ff" /><stop offset="1" stopColor="#1d3fc9" />
        </linearGradient>
      </defs>
      {/* keycap base (the darker lip) */}
      <rect x="4" y="8" width="56" height="52" rx="14" fill="#14298a" />
      {/* keycap top */}
      <rect x="4" y="4" width="56" height="50" rx="14" fill="url(#lg-cap)" />
      <rect x="10" y="9" width="44" height="38" rx="10" fill="#ffffff" opacity="0.10" />
      {/* क */}
      <text x="27" y="41" textAnchor="middle" fontFamily="'Noto Sans Devanagari','Mangal','Nirmala UI',sans-serif" fontWeight="700" fontSize="30" fill="#ffffff">क</text>
      {/* cursor */}
      <rect x="47" y="19" width="4" height="24" rx="2" fill="#ffb547" />
    </svg>
  )
}

export function Wordmark() {
  return <span className="wordmark"><b>Typing</b> <span>by Karan</span></span>
}
