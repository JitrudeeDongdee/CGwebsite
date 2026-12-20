import { useId, useState } from 'react'

/**
 * TDD (Thai Dongdee Engineering) logo mark — renders `public/favicon.svg`, the
 * same file the browser tab icon uses, so the logo only ever changes in one
 * place. Vector, so it stays crisp at any size and on any background. Falls
 * back to an inline copy of the same artwork if the file can't be loaded.
 */
// favicon.svg's artwork is 96×112 (same viewBox as the inline fallback below).
const LOGO_RATIO = 96 / 112

export function LogoMark({ size = 30 }: { size?: number }) {
  const [failed, setFailed] = useState(false)
  // Unique per instance — the fallback can render more than once on a page
  // (header + footer), and duplicate clipPath ids would cross-reference.
  const clipId = useId()
  const src = `${import.meta.env.BASE_URL}favicon.svg`
  // Explicit width (not `auto`): an SVG given only a height is an "unsized image
  // element" to the browser until the file's own ratio loads, so the header and
  // footer reflow sideways when it lands — Lighthouse pinned the whole page's
  // 0.41 CLS on exactly this (see MEMORY.md). width = height × the known ratio
  // reserves the box up front, with no reflow and no loss of crispness.
  const width = Math.round(size * LOGO_RATIO)

  if (!failed) {
    return (
      <img
        src={src}
        alt="TDD"
        width={width}
        height={size}
        onError={() => setFailed(true)}
        style={{ display: 'block', height: size, width, flexShrink: 0 }}
      />
    )
  }

  // Fallback approximation (only if the PNG is unavailable).
  return (
    <svg
      width={size}
      height={(size * 112) / 96}
      viewBox="0 0 96 112"
      role="img"
      aria-label="TDD"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M16 6 H80 A10 10 0 0 1 90 16 V60 C90 86 72 100 48 108 C24 100 6 86 6 60 V16 A10 10 0 0 1 16 6 Z" />
        </clipPath>
      </defs>
      <path
        d="M16 6 H80 A10 10 0 0 1 90 16 V60 C90 86 72 100 48 108 C24 100 6 86 6 60 V16 A10 10 0 0 1 16 6 Z"
        fill="#C8102E"
      />
      <text
        x="48"
        y="53"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="'Archivo Black','Arial Black',system-ui,sans-serif"
        fontWeight={900}
        fontSize="31"
        letterSpacing="-2"
      >
        TDD
      </text>
      {/* Clipped to the shield so the strokes can't poke past the red edge. */}
      <g fill="#FFFFFF" clipPath={`url(#${clipId})`}>
        <rect x="9" y="72" width="49" height="6.5" rx="3.25" transform="rotate(-20 33 75)" />
        <rect x="15" y="85" width="41" height="6.5" rx="3.25" transform="rotate(-20 35 88)" />
      </g>
    </svg>
  )
}
