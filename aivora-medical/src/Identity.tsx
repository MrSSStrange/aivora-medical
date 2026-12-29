import { initials, patients } from './model'

export function Avatar({
  id,
  size = 38,
  name = patients[id]?.name,
  kind = 'patient',
}: {
  id: number
  size?: number
  name?: string
  kind?: 'doctor' | 'staff' | 'patient'
}) {
  const cell =
    kind === 'staff'
      ? 13
      : kind === 'doctor'
        ? id < 5
          ? 8 + id
          : -1
        : id < 8
          ? id
          : id < 10
            ? 14 + id - 8
            : -1
  const portrait =
    cell >= 0
      ? { backgroundPosition: ((cell % 4) * 100) / 3 + '% ' + (Math.floor(cell / 4) * 100) / 3 + '%' }
      : {}
  return (
    <span
      aria-hidden
      className={'avatar a' + (id % 7) + (cell >= 0 ? ' portrait' : '')}
      style={{ width: size, height: size, fontSize: size * 0.327, ...portrait }}
    >
      {initials(name)}
    </span>
  )
}

export function Trace() {
  return (
    <svg viewBox="0 0 230 180" className="trace" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="tint" x1="0%" x2="95%" y1="55%" y2="35%">
          <stop stopColor="#284efb" />
          <stop offset=".58" stopColor="#4da4ff" />
          <stop offset="1" stopColor="#37ebcb" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#tint)">
        {Array.from({ length: 28 }, (_, i) => (
          <path
            key={i}
            style={{ strokeWidth: 0.78, opacity: 0.76 - i * 0.013 }}
            d={
              'M -20 ' +
              (55 + 3 * i) +
              ' C 50 ' +
              (48 + 4 * i) +
              ' 34 ' +
              (166 - 2 * i) +
              ' 112 ' +
              (95 - i * 1.6) +
              ' S 185 ' +
              (12 + i * 4) +
              ' 265 ' +
              (30 + i * 3.5)
            }
          />
        ))}
      </g>
    </svg>
  )
}
