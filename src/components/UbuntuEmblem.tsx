export function UbuntuEmblem({ size = 76 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 180 180" aria-label="Ubuntu">
      <defs>
        <linearGradient id="ubuntuCircleGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E95420" />
          <stop offset="100%" stopColor="#A62B47" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="90" r="84" fill="url(#ubuntuCircleGrad)" />
      <circle
        cx="90"
        cy="90"
        r="41"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="13"
        strokeDasharray="66 19"
        strokeDashoffset="10"
      />
      <circle cx="136" cy="64" r="11.5" fill="#FFFFFF" />
      <circle cx="90" cy="144" r="11.5" fill="#FFFFFF" />
      <circle cx="44" cy="64" r="11.5" fill="#FFFFFF" />
    </svg>
  );
}
