const COLORS = ['#ff4d5e', '#ffd45c', '#3ddc97', '#6ec6ff', '#ff9ad5']
const BULBS = Array.from({ length: 22 }, (_, i) => ({
  '--b': COLORS[i % COLORS.length],
  '--d': `${(i * 0.17).toFixed(2)}s`,
}))

export function ChristmasLights() {
  return (
    <div className="lights" aria-hidden="true">
      {BULBS.map((style, i) => (
        <span key={i} className="bulb" style={style} />
      ))}
    </div>
  )
}
