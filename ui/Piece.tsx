import type { Color, PieceSymbol } from 'chess.js'
import type { ReactNode } from 'react'

// Original Staunton silhouettes. One set of SVG definitions keeps every board
// piece, preview and captured-piece icon consistent at any display density.
function Shape({ type, side }: { type: PieceSymbol, side: Color }) {
  const white = side === 'w'
  const edge = white ? '#242c2b' : '#131c1e'
  const line = white ? '#343b37' : '#f4efe0'
  const shading = white ? '#9f927c' : '#070b0e'
  const stroke = { fill: 'none', stroke: line, strokeWidth: white ? 2.25 : 2 }
  const shade = { fill:shading, opacity:white ? .27 : .38, stroke:'none' }
  const glint = { fill: '#fff', opacity: white ? .88 : .15, stroke: 'none' }
  function foot(x = 12, top = 52) {
    const width = 72 - x * 2
    return <g transform={'translate(' + x + ' ' + top + ') scale(' + width / 48 + ' ' + (64-top)/12 + ')'}>
      <path d="M6 0H42Q46 1.8 47 7L48 10Q48 12 46 12H2Q0 12 0 10L1 7Q2 1.8 6 0Z"/>
      <path {...shade} d="M38 1H42Q46 3 46.5 10H2L2.5 8.7H40Q42 7 38 1Z"/>
      <path {...stroke} d="M4 3Q9 1.6 24 1.6T44 3" strokeWidth={white ? 1.8 : 1.7}/>
    </g>
  }
  function shaft(w = 1) {
    return <g transform={'translate(36 0) scale(' + w + ' 1) translate(-36 0)'}>
      <path d="M25 33H47C46 40 46 45 53 52L53 54H19L19 52C26 45 26 40 25 33Z"/>
      <path {...shade} d="M40 35H45C44 42 46 47 50 51H43Q41 46 40 35Z"/>
      <path {...glint} d="M28 37L31 37Q31 46 28 49L25 49Q29 43 28 37Z"/>
    </g>
  }
  let artwork: ReactNode
  switch (type) {
    case 'p': artwork = <>
      <path d="M20.2 54C24.8 49 28.2 45 28.3 36A12 12 0 1 1 43.7 36C43.8 45 47.2 49 51.8 54Z"/>
      <path {...shade} d="M42 18Q49 26 42 34L41 35Q41 46 48.5 53H41L38 35Q46 30 42 18"/>
      <path {...glint} d="M27 26Q28 18 36 17Q30 20 30 26Z"/>
      <path {...glint} d="M31 38L33 38L31 50L27 50Q30 45 31 38Z"/>
      {foot(15.4,52)}
    </>; break
    case 'r': artwork = <>
      <path d="M19 27H53L49.7 32V47L54 51V55H18V51L22.3 47V32Z"/>
      <path {...shade} d="M41 29H51L48 32V47L52 52H45L43 48V32Z"/>
      <path {...glint} d="M25 33H28V46H25Z"/>
      <path d="M14.5 13H23.5V20.5H31.5V13H40.5V20.5H48.5V13H57.5V26.5L53 30H19L14.5 26.5Z"/>
      <path {...shade} d="M16 25H52Q54 24 54 14H56V26L52 29H20Z"/>
      <path {...stroke} d="M18 26H54M22 31.5H50M22.3 47H49.7"/>
      {foot(11.5,52)}
    </>; break
    case 'n': artwork = <>
      <path d="M16 55Q17 46 27 41C33 38 33 34 34 29L26 35Q22 35 19 38Q12 47 7.5 36L10 31L15 25L18 18L23 15L23 7Q28 8 31 12L35 6L38 12Q57 16 59 38L61 54Z"/>
      <path {...shade} d="M37 13Q59 18 59 53H50L47 47C54 38 51 20 37 13Z"/>
      <path {...stroke} d="M37 13Q51 20 51 36Q51 44 55 49M34 29L37 26"/>
      <path fill={line} stroke="none" d="M19.5 23L27 19L25.5 23Q23 25.5 19.5 23Z"/>
      <ellipse cx="13.2" cy="34.6" rx="1.55" ry="2.15" transform="rotate(32 13.2 34.6)" fill={line} stroke="none"/>
      <path {...glint} d="M24 50Q25 47 30 44Q37 38 37 30Q40 39 34 45L29 50Z"/>
      {foot(11,52)}
    </>; break
    case 'b': artwork = <>
      {shaft(.88)}
      <path d="M24.5 39Q13 32 22.6 21L33 12H39L50 22Q58 32 47.5 39Z"/>
      <path {...shade} d="M39 15C48 24 49 30 42 38H47Q55 29 48 22Z"/>
      <path {...glint} d="M23 28Q24 23 32 18Q27 24 27 28Z"/>
      <circle cx="36" cy="10" r="4.5"/>
      <path {...stroke} strokeWidth="3.1" d="M45 18.5L34 30"/>
      <path d="M22 37H50Q53 37 53 40Q53 43 49 43H23Q19 43 19 40Q19 37 22 37Z"/>
      {!white && <path {...stroke} d="M23 39H49"/>}
      <path d="M36 50C31 55 17 50.5 10 57L7.8 62Q22 66 36 60Q50 66 64.2 62L62 57C55 50.5 41 55 36 50Z"/>
      <path {...stroke} d="M13 58Q29 59 36 55Q43 59 59 58"/>
    </>; break
    case 'q': artwork = <>
      {shaft(1.2)}
      <path d="M18 39L10 18L24.7 31L21.5 13L32.5 28L36 9L39.5 28L50.5 13L47.3 31L62 18L54 39L51 43H21Z"/>
      <path {...shade} d="M58 24L52 39L48 38L52 30ZM43 37L46 24L47 32L46 36Z"/>
      <path {...stroke} d="M19 37Q36 31 53 37M21 42Q36 37.5 51 42M20 50Q36 46 52 50"/>
      {[[9,16.5],[21,11],[36,8],[51,11],[63,16.5]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3.55" strokeWidth="2.2"/>)}
      {foot(10,52)}
    </>; break
    case 'k': artwork = <>
      <path d="M29 9H33V4.5H39V9H43V14H39V20H33V14H29Z" strokeWidth="2.2"/>
      <path d="M23.5 39Q20 32 25 24L31 18Q36 13 41 18L47 24Q52 32 48.5 39Z"/>
      {shaft(1.23)}
      <path d="M19 43Q5 31 11.5 22C18 14.8 30 22 36 35C42 22 54 14.8 60.5 22Q67 31 53 43Q36 38.5 19 43Z"/>
      <path {...shade} d="M56 22Q60 31 45 39L52 41Q66 28 56 22Z"/>
      <path {...glint} d="M14 29Q12 21 20 22Q15 24 17 32Z"/>
      <path {...stroke} d="M18.5 42Q36 36 53.5 42M20 47Q36 41.5 52 47M19 51Q36 46.5 53 51"/>
      {!white && <path {...stroke} d="M27 23Q33 28 36 35Q39 28 45 23"/>}
      {foot(10.5,52)}
    </>; break
  }
  return <g fill={'url(#piece-' + side + ')'} stroke={edge} strokeWidth={white ? 2.6 : 2.55} strokeLinecap="round" strokeLinejoin="round">{artwork}</g>
}

export function PieceDefs() {
  return <svg aria-hidden="true" className="piece-defs" width="0" height="0" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="piece-w" x1=".25" y1=".15" x2=".7" y2="1">
        <stop stopColor="#fffef9"/><stop offset=".65" stopColor="#fffaf0"/><stop offset="1" stopColor="#f1eadb"/>
      </linearGradient>
      <linearGradient id="piece-b" x1=".15" y1=".05" x2=".9" y2=".85">
        <stop stopColor="#42484a"/><stop offset=".55" stopColor="#292f31"/><stop offset="1" stopColor="#202526"/>
      </linearGradient>
      {(['w','b'] as const).flatMap(side => (['p','r','n','b','q','k'] as const).map(type =>
        <symbol viewBox="0 0 72 72" id={side + type} key={side + type}><Shape type={type} side={side}/></symbol>))}
      <clipPath id="left-half"><rect width="36" height="72"/></clipPath>
    </defs>
  </svg>
}

export function Piece({ type, color, className = '' }: { type: PieceSymbol, color: Color | 'random', className?: string }) {
  return <svg className={'piece ' + className} viewBox="0 0 72 72" aria-hidden="true" focusable="false">
    <use href={'#' + (color === 'random' ? 'b' : color) + type}/>
    {color === 'random' && <use href={'#w' + type} clipPath="url(#left-half)"/>}
  </svg>
}

