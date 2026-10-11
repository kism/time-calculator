// The dwitter themes' background: the active theme's data-dweet picks one of these dweets (dwitter.net) to draw while
// the canvas shows. x, S, C, T, R and t are the names dwitter gives its code
const c = document.getElementById('dweet') as HTMLCanvasElement
const x = c.getContext('2d') as CanvasRenderingContext2D
const { sin: S, cos: C, tan: T } = Math
const R = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`

// Each draws in the dweet's 1920x1080 units through set (its setTransform), scaled to the window's height and centred,
// so it gets w units of width rather than 1920
type Dweet = (
  t: number,
  w: number,
  set: (a: number, b: number, c: number, d: number, e: number, f: number) => void,
) => void
const dweets: Record<string, Dweet> = {
  // Dunes, as many columns as fill the width
  36409(t, w, set) {
    set(1, 0, 0, 1, 0, 0)
    const columns = Math.ceil(w / 6) + 1
    for (let z = 31; z > 0.5; z *= 0.98)
      for (let i = columns; i--; ) {
        const X = ((i - columns / 2) * z) / 99
        const Z = z + t * 3
        const v = X + S(Z / 4) * 2
        const h = S(v) + C(X / 7 + Z / 9) / 2
        x.fillStyle = z < 31 ? `hsl(35,60%,${25 + z * 2 + +(C(v) > 0) * 25}%)` : '#8cf'
        // 7 wide: no hairlines between scaled columns
        x.fillRect((i - columns / 2) * 6 + 960, z < 31 ? 350 + ((3 - h) * 300) / z : 0, 7, 1080)
      }
  },
  // A tunnel of dots that's never cleared, so it paints trails
  18597(t, _w, set) {
    for (let i = 999; i--; ) {
      x.fillStyle = R(9, i / 4, i / 3)
      const s = 24e3 / i
      const a = i + 60 * t
      set(s, 0, 0, 4 * s, 960 - i + 9 * s * C(a), 540 + 8 * s * S(a))
      x.rotate(T(a * a))
      x.fillRect(-1, -1, 2, 2)
    }
  },
}

// With reduced motion, one still frame
const still = matchMedia('(prefers-reduced-motion: reduce)')
let drawn = false
let current: string | undefined
// Dwitter's clock: t is frames / 60 at no more than 60 frames a second, not real time. Some dweets rely on it, like
// 18597 whose angles land on whole numbers and so repeat
let ticks = 0
let last = -Infinity

function frame(ms: number): void {
  requestAnimationFrame(frame)
  const id = document.querySelector<HTMLStyleElement>('style.theme[media="all"]')?.dataset.dweet
  if (!id || !c.checkVisibility()) return
  // Matching the window or switching dweet starts a fresh canvas
  if (id !== current || c.width !== c.clientWidth || c.height !== c.clientHeight) {
    c.width = c.clientWidth
    c.height = c.clientHeight
    current = id
    drawn = false
  }
  if ((still.matches && drawn) || ms - last < 1000 / 60 - 2) return
  drawn = true
  last = ms
  const k = c.height / 1080
  const w = c.width / k
  const ox = (w - 1920) / 2
  dweets[id](still.matches ? 0 : ticks++ / 60, w, (a, b, cc, d, e, f) =>
    x.setTransform(k * a, k * b, k * cc, k * d, k * (e + ox), k * f),
  )
}
requestAnimationFrame(frame)

// A module, so its names stay its own
export {}
