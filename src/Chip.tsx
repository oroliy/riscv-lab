import { memo, useId } from 'react'
// Coordinates on the projected chip surface, with positive depth towards the viewer.
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
const colors = [
  ['#1654db', '#3085ff', '#74c5ff', '#d3eeff', '#153eb7'],
  ['#6430d5', '#925aff', '#c09bff', '#eee4ff', '#4716ad'],
  ['#008778', '#04bea2', '#66efce', '#cdfff1', '#00665d'],
  ['#e67300', '#ff9c12', '#ffce53', '#fff0bb', '#c85500'],
  ['#d92862', '#ff5889', '#ff9cba', '#ffe2ed', '#b91c53'],
]
const iso = (y: number) => 'matrix(.86 .455 -.86 .455 100 ' + y + ')'
export const Chip = memo(function Chip({ stage: i }: { stage: number }) {
  const [dark, base, light, pale, edge] = colors[i]
  const prefix = useId()
  const id = (s: string) => prefix + s
  const fill = (s: string) => 'url(#' + id(s) + ')'
  const gradient = (key: string, stops: string[], vertical = false) => (
    <linearGradient id={id(key)} x2={vertical ? '.25' : '1'} y2={vertical ? '1' : '0'}>
      {stops.map((s, n) => (
        <stop key={n} offset={n / (stops.length - 1)} stopColor={s} />
      ))}
    </linearGradient>
  )
  const slab = (y: number, w: number, h: number, top: string, side = fill('side'), r = 7) => {
    const a = 0.86 * (w - r),
      b = 0.455 * (w - r)
    const path =
      'M ' +
      -a +
      ' ' +
      0.455 * -r +
      ' l ' +
      0.86 * (w - 2 * r) +
      ' ' +
      -0.455 * (w - 2 * r) +
      ' q ' +
      0.86 * r +
      ' ' +
      -0.91 * r +
      ' ' +
      1.72 * r +
      ' 0 L ' +
      a +
      ' ' +
      -0.455 * r +
      ' Q ' +
      0.86 * w +
      ' 0 ' +
      a +
      ' ' +
      0.455 * r +
      ' L ' +
      0.86 * r +
      ' ' +
      b +
      ' Q 0 ' +
      0.455 * w +
      ' ' +
      -0.86 * r +
      ' ' +
      b +
      ' L ' +
      -a +
      ' ' +
      0.455 * r +
      ' Q ' +
      -0.86 * w +
      ' 0 ' +
      -a +
      ' ' +
      -0.455 * r +
      'Z'
    return (
      <g transform={'translate(100 ' + y + ')'}>
        <path d={path} transform={'translate(0 ' + h + ')'} fill={side} />
        <path d={`M${-a - 0.43 * r} 0 H${a + 0.43 * r} v${h} H${-a - 0.43 * r}Z`} fill={side} />
        <path d={path} fill={top} stroke="white" strokeWidth="1.4" strokeOpacity=".8" />
      </g>
    )
  }
  const square = (y: number, width: number, fill: string, r = 6) => (
    <rect transform={iso(y)} x={-width / 2} y={-width / 2} width={width} height={width} rx={r} fill={fill} />
  )
  const pins = (y: number, count: number, spread: number, length: number) => (
    <g transform={iso(y)}>
      {seq(4).map((k) => (
        <g key={k} transform={'rotate(' + 90 * k + ')'}>
          {seq(count).map((j) => (
            <g key={j} transform={'translate(' + (j - (count - 1) / 2) * spread + ' 0)'}>
              <path d={'M-2.1 32h4.2v' + length + 'h-4.2Z'} fill={dark} opacity=".75" />
              <path d={'M-2.1 31h3.7v' + (length - 0.5) + 'h-3.7Z'} fill={fill('pin')} />
            </g>
          ))}
        </g>
      ))}
    </g>
  )
  const lines = (y: number) => (
    <g transform={iso(y)} fill="none" stroke={dark} strokeWidth="1.1" opacity=".4">
      {seq(4).map((n) => (
        <g key={n} transform={'rotate(' + n * 90 + ')'}>
          {[-1, 1].map((k) => (
            <g key={k} transform={'scale(' + k + ' 1)'}>
              <path d="M6 30v7l4 4M17 29v9M25 28v5l9 9M33 23h5l4 4" />
              <circle cx="10" cy="41" r="1.5" />
              <circle cx="17" cy="39" r="1.7" />
              <circle cx="34" cy="42" r="1.7" />
            </g>
          ))}
        </g>
      ))}
    </g>
  )
  return (
    <svg className="chip" viewBox="0 0 200 160" aria-hidden="true">
      <defs>
        {gradient('side', [base, light, base, base, dark, edge, dark, base])}
        {gradient('deep', [dark, edge, dark, base, dark, edge, edge, dark])}
        {gradient('pin', [base, light, base])}
        {gradient('surface', ['#fff', pale, light], true)}
        {gradient('color', [light, base, dark], true)}
        {gradient('frost', ['#fff', pale, pale], true)}
        {gradient('glass', [light, base, base], true)}
        {gradient('thin', [light, pale, light, base, light, base, light])}
        <filter id={id('blur')} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <g filter={fill('blur')} opacity=".23">
        {square(106, 96, base, 13)}
      </g>
      {pins(98, 10, 7.9, 20)}
      {slab(87, 93, 11, fill('color'), fill('deep'))}
      {slab(82, 96, 6, fill('surface'), fill('side'))}
      {lines(82)}
      {square(82, 72, fill('color'))}
      <g opacity=".38" filter={fill('blur')}>
        {square(82, 66, edge)}
      </g>
      {i === 0 && (
        <>
          {slab(72, 69, 7, fill('frost'))}
          {slab(60, 69, 7, fill('frost'))}
          {slab(47, 69, 8, fill('surface'))}
          <g transform={iso(47)}>
            {[29, 38, 24, 34].map((w, n) => (
              <g key={n} transform={'translate(-23 ' + (-20 + n * 11) + ')'}>
                <rect width="6" height="6" rx="1.3" fill={base} />
                <rect x="11" width={w} height="6" rx="2" fill={n % 2 ? base : dark} />
              </g>
            ))}
          </g>
        </>
      )}
      {i === 1 && (
        <>
          {pins(77, 8, 7.4, 10)}
          {slab(63, 68, 14, fill('color'))}
          {slab(58, 60, 5, fill('surface'), fill('thin'))}
          {seq(9).map((j) => (
            <g
              key={j}
              transform={`translate(${((j % 3) - Math.floor(j / 3)) * 14.4} ${(Math.floor(j / 3) + (j % 3) - 2) * 7.6})`}
            >
              {slab(47, 14, 9, fill('glass'), fill('side'), 2)}
            </g>
          ))}
        </>
      )}
      {i === 2 && (
        <>
          {slab(69, 69, 9, fill('frost'))}
          <g transform={iso(48)}>
            {seq(22).map((k) => (
              <path
                key={k}
                transform={`translate(${(22 - k) * 1.04} ${(22 - k) * 1.04})`}
                d="M-38 -32H-9L0 -20 9 -32H38L24 31H-24Z"
                strokeLinejoin="round"
                strokeWidth="3"
                fill={dark}
                stroke={dark}
              />
            ))}
            <path d="M38 -32l-14 63 23 23 14-63Z" fill={base} />
            <path d="M-24 31H24L47 54H-1Z" fill={fill('color')} />
            <path
              d="M-38 -32H-9L0 -20 9 -32H38L24 31H-24Z"
              strokeLinejoin="round"
              fill={fill('glass')}
              stroke="#ecfffb"
              strokeWidth="2.4"
            />
            <path d="M-14 3H14M0 -11V17" stroke="white" strokeWidth="7" strokeLinecap="round" />
          </g>
        </>
      )}
      {i === 3 && (
        <>
          {[69, 54, 39].map((y, k) => (
            <g key={k}>
              {slab(y, 68, 12, fill('surface'))}
              <g transform={`matrix(1 .525 0 1 49 ${y + 6})`}>
                {[0, 6, 12].map((x) => (
                  <rect key={x} x={x} width="3" height="4.2" rx=".9" fill="white" />
                ))}
              </g>
              <path
                d={'M 109 ' + (y + 32) + ' l 39 -20.5'}
                stroke={pale}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          ))}
          <g transform={iso(39)}>
            {seq(4).map((n) => (
              <rect
                key={n}
                x="-23"
                y={-21 + n * 11.5}
                width="46"
                height="8"
                fill={n === 0 ? base : fill('color')}
                rx="2"
              />
            ))}
          </g>
        </>
      )}
      {i === 4 && (
        <>
          {slab(71, 72, 8, fill('frost'))}
          <g transform={iso(70)}>
            <rect x="-25" y="-10" width="50" height="20" rx="4" fill={base} />
            <rect x="-23" y="-7" width="46" height="16" rx="3" fill={edge} />
          </g>
          <g transform="matrix(1 -.45 0 1 100 70)" strokeLinejoin="round">
            {seq(13).map((n) => (
              <path
                key={n}
                transform={`translate(${n - 8} ${n - 8})`}
                d="M-11 -54H11V-29H24L0 0 -24 -29H-11Z"
                stroke={dark}
                strokeWidth="3"
                fill={dark}
              />
            ))}
            <path d="M-20 -62H3L16 -49H-7Z" fill={light} />
            <path d="M-33 -37H-14L-1 -24H-20Z" fill={light} />
            <path d="M15 -37H16L29 -24H15Z" fill={light} />
            <path
              d="M-7 -50H15V-25H28L4 4 -20 -25H-7Z"
              fill={fill('color')}
              stroke={pale}
              strokeWidth="1.4"
            />
          </g>
        </>
      )}
    </svg>
  )
})
