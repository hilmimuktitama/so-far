// Turns the live text into shapes a 3D look can use. Works with any story, font and screen size.
// The text itself stays on the page, unseen, so a click, a keyboard and a screen reader still find it.
const FONT = 112,
  PAD = 24,
  CELL = 160,
  COLS = 12,
  ROWS = 20

// How high a skin of this shape rises when air fills it: relax it until every point is a little higher than its neighbours.
function inflate(mask, w) {
  const u = new Float32Array(w * w),
    inside = []
  for (let y = 1; y < w - 1; y++) for (let x = 1; x < w - 1; x++) if (mask[y * w + x] > 0.5) inside.push(y * w + x)
  for (let n = 0; n < 70; n++)
    for (const i of inside) u[i] += 1.8 * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 1) / 4 - u[i])
  return u
}

export function letters(gl) {
  const list = [],
    cells = new Map(),
    pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  pen.canvas.width = pen.canvas.height = CELL
  const texture = gl.createTexture(),
    rows = ROWS
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, COLS * CELL, rows * CELL, 0, gl.RGBA, gl.FLOAT, null)
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v)
  // One cell for each letter: how much of a pixel it covers, its height, and its slope.
  function cell(text, style) {
    const font = `${style.fontStyle} ${style.fontWeight} ${FONT}px ${style.fontFamily}`,
      key = font + text
    if (cells.has(key)) return cells.get(key)
    if (cells.size >= COLS * rows) return null
    const n = cells.size,
      m = ((pen.font = font), pen.measureText(text)),
      up = m.fontBoundingBoxAscent,
      down = m.fontBoundingBoxDescent
    pen.clearRect(0, 0, CELL, CELL)
    pen.textBaseline = 'alphabetic'
    pen.fillText(text, PAD, CELL / 2 + (up - down) / 2)
    const px = pen.getImageData(0, 0, CELL, CELL).data,
      mask = Float32Array.from({ length: CELL * CELL }, (_, i) => px[i * 4 + 3] / 255),
      u = inflate(mask, CELL),
      out = new Float32Array(CELL * CELL * 4)
    for (let i = CELL + 1; i < u.length - CELL - 1; i++)
      out.set([mask[i], u[i], (u[i + 1] - u[i - 1]) / 2, (u[i + CELL] - u[i - CELL]) / 2], i * 4)
    const at = [n % COLS, Math.floor(n / COLS)]
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, at[0] * CELL, at[1] * CELL, CELL, CELL, gl.RGBA, gl.FLOAT, out)
    cells.set(key, at)
    return at
  }
  return {
    list,
    texture,
    // Reads which sentence is how far. Called for each day.
    read(sentences) {
      sentences.forEach((s, n) => {
        if (s.scene) return
        // The words change on the day a promise starts or stops holding, and then the old letters are gone.
        if (!s.el.querySelector('.letter')) {
          for (let i = list.length; i--;) if (list[i].n === n) list.splice(i, 1)
          sofar
            .split(s.el)
            .forEach((el, i) => list.push({ el, n, i, seed: Math.random(), progress: 0, x: null, hit: 0 }))
        }
        for (const l of list)
          if (l.n === n) {
            l.goal = s.progress
            l.works = s.works
          }
      })
    },
    // Where each letter is now, in the window. They glide when the text makes room, but never lag behind a scroll.
    place(step) {
      const rows = []
      for (const l of list)
        rows.push([
          l,
          l.el.getBoundingClientRect(),
          (l.style ??= (s => ({ fontStyle: s.fontStyle, fontWeight: s.fontWeight, fontFamily: s.fontFamily, size: 0 }))(
            getComputedStyle(l.el)
          ))
        ])
      const sizes = new Map(),
        quiet = new Map()
      for (const [l, b, style] of rows) {
        const s = l.el.parentElement.parentElement ?? l.el.parentElement
        if (!sizes.has(s)) {
          sizes.set(s, parseFloat(getComputedStyle(s).fontSize))
          quiet.set(s, !!s.closest('.quiet'))
        }
        l.size = sizes.get(s)
        // A story with more different letters than fit is still told: those letters stay ordinary text.
        if (l.cell === undefined && !(l.cell = cell(l.el.textContent, style))) l.el.style.color = sofar.colours.ink
        const x = b.left,
          y = b.top + b.height / 2 + scrollY,
          first = l.x === null,
          k = first ? 1 : 1 - Math.exp(-step * 11)
        l.x = first ? x : l.x + (x - l.x) * k
        l.y = first ? y : l.y + (y - l.y) * k
        l.wide = b.width
        l.progress += (l.goal - l.progress) * (1 - Math.exp(-step * (2 + l.seed * 3)))
        l.hit *= Math.exp(-step * 3.5)
        l.dim = (l.dim ?? 1) + ((quiet.get(s) ? 0.35 : 1) - (l.dim ?? 1)) * (1 - Math.exp(-step * 8))
      }
    },
    // Nine numbers a letter: place, size, its cell, progress, touch, dim and a number of its own.
    fill(data) {
      const drawn = list.filter(l => l.cell)
      drawn.forEach((l, i) =>
        data.set(
          [
            l.x - (PAD * l.size) / FONT,
            l.y - scrollY - ((CELL / 2) * l.size) / FONT,
            (CELL * l.size) / FONT,
            l.cell[0],
            l.cell[1],
            l.progress,
            l.hit,
            l.dim,
            l.seed
          ],
          i * 9
        )
      )
      return drawn.length
    }
  }
}

export function program(gl, vertex, fragment) {
  const p = gl.createProgram()
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
  ]) {
    const s = gl.createShader(kind)
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + text)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
    gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, 'box')
  gl.bindAttribLocation(p, 1, 'cell')
  gl.bindAttribLocation(p, 2, 'own')
  gl.linkProgram(p)
  const at = {}
  return {
    use(values) {
      gl.useProgram(p)
      for (const [k, v] of Object.entries(values)) {
        at[k] ??= gl.getUniformLocation(p, k)
        ;[].concat(v).length === 1 ? gl.uniform1f(at[k], v) : gl[`uniform${v.length}f`](at[k], ...v)
      }
    }
  }
}

// The numbers of `fill` for the graphics card, once for each letter.
export function buffer(gl) {
  const data = new Float32Array(9 * 4000),
    b = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, b)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  ;[
    [0, 3, 0],
    [1, 2, 12],
    [2, 4, 20]
  ].forEach(([i, n, from]) => {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, from)
  })
  return {
    data,
    send(n) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 9)
    },
    each(k) {
      for (let i = 0; i < 3; i++) gl.vertexAttribDivisor(i, k)
    }
  }
}
export const CELLS = `vec2(${COLS}., ${ROWS}.)`
export const NOISE = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float cloud(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`
