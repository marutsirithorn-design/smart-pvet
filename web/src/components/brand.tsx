// Original artwork for the app (no third-party logos). Official logos can be added by the admin
// in Settings (logo image links) and are shown on the landing page.

export function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a98bf8" />
          <stop offset="1" stopColor="#6a3ec5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#bm)" />
      {/* four steps = four quality levels */}
      <rect x="10" y="30" width="6" height="8" rx="1.5" fill="#fff" opacity=".55" />
      <rect x="18" y="25" width="6" height="13" rx="1.5" fill="#fff" opacity=".7" />
      <rect x="26" y="20" width="6" height="18" rx="1.5" fill="#fff" opacity=".85" />
      <rect x="34" y="14" width="6" height="24" rx="1.5" fill="#fff" />
      <path d="M11 19.5l4 4 9-9" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Gear({ cx, cy, r, color, opacity = 1 }: { cx: number; cy: number; r: number; color: string; opacity?: number }) {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <g transform={`translate(${cx} ${cy})`} opacity={opacity}>
      {teeth.map((a) => (
        <rect key={a} x={-r * 0.18} y={-r * 1.25} width={r * 0.36} height={r * 0.5} rx={r * 0.08} fill={color} transform={`rotate(${a})`} />
      ))}
      <circle r={r} fill={color} />
      <circle r={r * 0.42} fill="#f6f3ff" />
    </g>
  );
}

/** Hero illustration: a growth staircase of four levels, a checklist and gears. */
export function HeroIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 380" className={className} role="img" aria-label="ภาพประกอบ บันไดสี่ระดับคุณภาพและแบบประเมิน">
      <defs>
        <linearGradient id="step" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a98bf8" />
          <stop offset="1" stopColor="#7c4fe0" />
        </linearGradient>
        <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f1ecff" />
        </linearGradient>
      </defs>
      <circle cx="300" cy="190" r="170" fill="#ece6ff" />
      <circle cx="420" cy="80" r="46" fill="#ddd2fe" opacity=".7" />
      <Gear cx={96} cy={86} r={30} color="#c6b3fc" />
      <Gear cx={146} cy={130} r={18} color="#ddd2fe" />
      <Gear cx={492} cy={330} r={20} color="#c6b3fc" opacity={0.8} />

      {/* four-level staircase */}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={214 + i * 66} y={300 - i * 48} width={60} height={40 + i * 48} rx={10} fill="url(#step)" opacity={0.55 + i * 0.15} />
          <text x={244 + i * 66} y={328 - i * 48} textAnchor="middle" fontSize="20" fontWeight="600" fill="#fff" fontFamily="Prompt, sans-serif">
            {i + 1}
          </text>
        </g>
      ))}
      {/* flag on top */}
      <line x1="442" y1="156" x2="442" y2="104" stroke="#55339c" strokeWidth="4" strokeLinecap="round" />
      <path d="M444 106h40l-10 12 10 12h-40z" fill="#f59e0b" />

      {/* checklist card */}
      <g transform="translate(18 196) rotate(-6)">
        <rect width="150" height="170" rx="16" fill="url(#card)" stroke="#ddd2fe" strokeWidth="2" />
        <rect x="18" y="18" width="80" height="10" rx="5" fill="#c6b3fc" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(18 ${48 + i * 28})`}>
            <rect width="18" height="18" rx="5" fill={i < 3 ? '#7c4fe0' : '#fff'} stroke="#a98bf8" strokeWidth="2" />
            {i < 3 && <path d="M4 9l3.5 3.5L14 6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
            <rect x="28" y="5" width={i % 2 ? 70 : 90} height="8" rx="4" fill="#ddd2fe" />
          </g>
        ))}
      </g>

      {/* link chip */}
      <g transform="translate(250 36)">
        <rect width="150" height="44" rx="22" fill="#fff" stroke="#ddd2fe" strokeWidth="2" />
        <circle cx="24" cy="22" r="12" fill="#ece6ff" />
        <path d="M19 24l-1.5 1.5a3.5 3.5 0 01-5-5L15 18m9 2l1.5-1.5a3.5 3.5 0 015 5L28 26m-9-1l6-6" transform="translate(-2 -1)" fill="none" stroke="#7c4fe0" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="46" y="17" width="88" height="10" rx="5" fill="#ddd2fe" />
      </g>
    </svg>
  );
}

/** Small illustrated icons for the landing cards. */
export function CardIcon({ kind }: { kind: 'guide' | 'school' | 'committee' | 'admin' }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      {kind === 'guide' && (
        <>
          <path {...common} d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
          <path {...common} d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5A2.5 2.5 0 014 20.5zM8 7h8M8 11h6" />
        </>
      )}
      {kind === 'school' && (
        <>
          <path {...common} d="M3 10l9-6 9 6M5 10v9h14v-9M9 19v-5h6v5" />
          <path {...common} d="M12 4v3" />
        </>
      )}
      {kind === 'committee' && (
        <>
          <path {...common} d="M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 20a5.5 5.5 0 0111 0" />
          <path {...common} d="M15 13l2 2 4-4" />
        </>
      )}
      {kind === 'admin' && (
        <>
          <path {...common} d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
          <path {...common} d="M9.5 12l2 2 3.5-4" />
        </>
      )}
    </svg>
  );
}
