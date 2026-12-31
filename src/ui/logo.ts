const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** A waving chequered flag, 5 squares by 3: `at` is a point on the cloth, from 0 to 1 each way. */
const at = (u: number, v: number) => `${(-17 + 122 * u - 9 * v).toFixed(1)} ${(46 + 72 * v - 8 * Math.sin(2 * Math.PI * u)).toFixed(1)}`
const cloth = (u0: number, u1: number, v0: number, v1: number) => {
  const across = Array.from({ length: 9 }, (_, i) => u0 + (u1 - u0) * i / 8)
  return `M${[...across.map(u => at(u, v0)), ...across.reverse().map(u => at(u, v1))].join('L')}z`
}
const SQUARES = Array.from({ length: 15 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => cloth(x / 5, (x + 1) / 5, y / 3, (y + 1) / 3)).join('')
const POLE = 'M-35 168L-16 42'
/** The Flat Out flag, the same on every game in the series. */
export const FLAG = `<path d="${POLE}" stroke="#1d1e23" stroke-width="18" stroke-linecap="round"/><path d="${POLE}" stroke="#7b8594" stroke-width="7" stroke-linecap="round"/>
    <path fill="#fff" d="${cloth(0, 1, 0, 1)}"/><path fill="#1d1e23" d="${SQUARES}"/><path fill="none" stroke="#1d1e23" stroke-width="7" stroke-linejoin="round" d="${cloth(0, 1, 0, 1)}"/>`
/** The app icon: a monster truck parked on somebody's car, about 260 × 200 from the origin. */
const BODY = 'M6 92V56q0-10 10-10h70l22-32q6-8 16-8h38q10 0 15 8l20 32 42 7q18 4 18 19v20z', FLAT = 'M10 214q-2-20 16-22l38-4 22-17q6-5 14-5h62q8 0 15 5l22 16 36 5q18 3 16 22z'
const wheel = (x: number) => `<circle cx="${x}" cy="124" r="49" fill="#2f3138"/><path fill="none" stroke="#4d505a" stroke-width="9" stroke-dasharray="11 12.4" d="M${x - 41} 124a41 41 0 1 1 82 0a41 41 0 1 1-82 0"/><circle cx="${x}" cy="124" r="23" fill="#ffbe3d" stroke-width="7"/><circle cx="${x}" cy="124" r="6" fill="#1d1e23" stroke="none"/>`
/** The truck on its own, without the flag or what it's standing on, and the white border that goes behind it: for the icon and the logo. */
const CAR = `
    <path fill="none" stroke="#1d1e23" stroke-width="20" stroke-linecap="round" d="M56 120h148"/><path fill="none" stroke="#9aa0a8" stroke-width="7" stroke-linecap="round" d="M56 120h148"/>
    <path fill="#e2372d" d="${BODY}"/><path fill="#9fd0d8" stroke-width="7" d="M100 45l17-24q3-4 8-4h11v28zM150 17h10q6 0 9 4l15 24h-34z"/>
    <path fill="#ffbe3d" stroke="none" d="M226 60q-24-8-44 0 10 2 14 6-30-6-54 4 14 0 20 5-34-4-62 7h126z"/>
    <circle cx="230" cy="72" r="9" fill="#ffe08a" stroke-width="6"/>${wheel(54)}${wheel(204)}`
const OUTLINE = `<path d="${BODY}"/><circle cx="54" cy="124" r="49"/><circle cx="204" cy="124" r="49"/>`
export const ICON = `
  <g fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round"><path d="${FLAT}"/><g transform="rotate(-6 130 124)">${OUTLINE}</g><path transform="translate(120 -56) scale(1.02)" d="${cloth(0, 1, 0, 1)}"/><path stroke-linecap="round" d="M87-10l14 40"/></g>
  <g transform="translate(120 -56) scale(1.02)">${FLAG}</g>
  <g stroke="#1d1e23" stroke-width="8" stroke-linejoin="round">
    <path fill="#4fe3b4" d="${FLAT}"/><path fill="#9fd0d8" stroke-width="6" d="M92 186l14-10h22v12zM140 176h22l14 10-36 2z"/>
    <g transform="rotate(-6 130 124)">${CAR}</g>
  </g>`
/** Where they stand on the logo: the flag is in the same place on every Flat Out game, and stays inside the end of the slab under it. */
const CAR_AT = 'translate(554 48) scale(.905)', FLAG_AT = 'translate(860 34) scale(.95)'
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. The words are a little closer together than usual, or there would be more between them. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: Tiny Tarmac's road-sign slabs with the car and the Flat Out flag, and a plate for the game's name. */
export const LOGO = `<svg class="logo-art" viewBox="0 -4 1000 604" role="img" aria-label="Tiny Tarmac: Crush Hour">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="${FLAG_AT}"><path d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="50" stroke-linecap="round"/></g><g transform="${CAR_AT}">${OUTLINE}<path d="M54 90h150v83H54z"/></g><path d="M196 414h610l-14 102H182z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="${FLAG_AT}">${FLAG}</g>
    <g transform="${CAR_AT}"><g stroke="#1d1e23" stroke-width="8" stroke-linejoin="round">${CAR}</g></g>
    <path fill="#4fe3b4" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M196 416h610l-14 100H182z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="90" fill="#26272d" textLength="440" lengthAdjust="spacingAndGlyphs">CRUSH HOUR</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" word-spacing="-3" stroke-linejoin="round" paint-order="stroke">Park on anything.</text>`)}
  </g></svg>`
