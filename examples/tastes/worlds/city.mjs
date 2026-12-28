// The story from above, at night. Every letter is a building that rises with the work. The lights go on when people can use it.
import { buffer, CELLS, letters, NOISE, program } from './letters.mjs'

const gl = sofar.back.getContext('webgl2', { antialias: false, alpha: false }),
  FLOORS = 24,
  DEEP = '.3'
if (gl) {
  const text = letters(gl),
    own = buffer(gl)
  // The roofs lie where the text is. Everything lower is further away, so it moves towards the point under the camera.
  const ground = program(
    gl,
    'void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0., 1.); }',
    `uniform vec2 size, under; uniform float t, down, k; out vec4 c; ${NOISE}
    void main() { vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / k; p = under + (p - under) * (1. + ${DEEP}); p.y += down; vec2 g = p / 30., id = floor(g), f = fract(g) - .5; float kind = hash(id);
      vec3 col = vec3(.024, .034, .1); float house = step(max(abs(f.x), abs(f.y)), .34); col = mix(col, vec3(.045, .06, .17) * (.7 + kind * .7), house);
      vec2 w = f * 9.; float win = step(.86, hash(floor(w) + id * 13.)) * house * step(.2, fract(w.x)) * step(.2, fract(w.y)); col += win * mix(vec3(1., .7, .32), vec3(.55, .7, 1.), step(.72, kind)) * .42;
      float row = hash(vec2(id.y, 3.)), car = fract(g.x * .06 + (row > .5 ? 1. : -1.) * t * (.02 + row * .03) + row * 7.); float lane = smoothstep(.07, .0, abs(f.y - .5)) + smoothstep(.07, 0., abs(f.y + .5)); col += lane * smoothstep(.02, .0, abs(car - .5)) * vec3(1., .82, .55) * .9;
      float v = length((gl_FragCoord.xy / size - .5) * vec2(1., 1.1)); c = vec4(col * (1.15 - v * .9), 1.); }`
  )
  const PLACE = `in vec3 box; in vec2 cell; in vec4 own; uniform vec2 size, under; uniform float floor_; out vec2 uv, q; out vec4 me; out float z;
    // A building is about as tall as its letter is wide, and leans away from the point under the camera.
    vec2 tall(vec2 p, float at) { vec2 mid = box.xy + box.z * .5, to = under - mid; float far = length(to), rise = mix(.12, 1., smoothstep(.1, .8, own.x)) + own.y * .5; return mix(p, mid, .05 * (1. - at) * rise) + to / far * far / (far + 260.) * box.z * .52 * rise * (1. - at); }`
  const glow = program(
    gl,
    `${PLACE} void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = k * 2. - 1.; me = own; z = 0.; uv = k; vec2 p = tall(box.xy + box.z * .5, 0.) + q * box.z * 1.7; gl_Position = vec4(p / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`,
    'in vec2 uv, q; in vec4 me; in float z; out vec4 c; void main() { float d = max(0., 1. - length(q)); c = vec4(vec3(1., .58, .2) * d * d * .1 * smoothstep(.85, 1., me.x) * me.z, 0.); }'
  )
  const wall = program(
    gl,
    `${PLACE} void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = k; uv = (cell + k) / ${CELLS}; me = own; z = floor_; vec2 p = tall(box.xy + k * box.z, floor_); gl_Position = vec4(p / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`,
    `uniform sampler2D map; uniform float t; in vec2 uv, q; in vec4 me; in float z; out vec4 c; ${NOISE}
    void main() { vec4 g = texture(map, uv); if (g.r < .02) discard; float on = smoothstep(.86, 1., me.x), h = sqrt(2. * max(g.g, 0.)), cover = smoothstep(.3, .7, g.r);
      vec2 room = vec2(floor(q.x * 30.) + floor(q.y * 30.) * 31., floor(z * 13.)); float gap = step(.3, fract(q.x * 30.)) * step(.35, fract(z * 13.)), someone = hash(room + me.w * 50.);
      vec3 side = mix(vec3(.07, .1, .25), vec3(.32, .18, .12), on) * (.45 + .6 * z) + gap * on * step(.32, someone) * vec3(1., .68, .28) * (.55 + .45 * someone) + gap * (1. - on) * step(.965, someone) * vec3(.4, .55, .9) * .7;
      float edge = smoothstep(5.5, 2.5, h); vec3 roof = mix(mix(vec3(.40, .50, .86), vec3(.80, .88, 1.), edge), mix(vec3(1., .87, .6), vec3(1., .97, .86), edge) , on);
      c = vec4(mix(side, roof, step(.999, z)), 1.) * cover * mix(.55, 1., me.z); }`
  )
  sofar.on('day', e => text.read(e.sentences))
  sofar.on('open', e => {
    for (const l of text.list) if (l.n === e.sentence) l.hit = e.depth === 1 ? 1 : 0.3
  })
  const goal = [0, 0],
    look = [0, 0]
  sofar.on('move', e => {
    goal[0] = e.x / innerWidth - 0.5
    goal[1] = e.y / innerHeight - 0.5
  })
  let last = 0
  const draw = ms => {
    const t = ms / 1000,
      step = Math.min(t - last, 0.05),
      size = [innerWidth, innerHeight]
    last = t
    for (let i = 0; i < 2; i++) look[i] += (goal[i] - look[i]) * (1 - Math.exp(-step * 3))
    const under = [innerWidth * (0.5 - look[0] * 0.5), innerHeight * (1.12 - look[1] * 0.3)]
    text.place(step)
    const n = text.fill(own.data)
    own.send(n)
    gl.viewport(0, 0, sofar.back.width, sofar.back.height)
    gl.disable(gl.BLEND)
    own.each(0)
    ground.use({
      size: [sofar.back.width, sofar.back.height],
      under,
      t,
      down: scrollY,
      k: sofar.back.width / innerWidth
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    own.each(1)
    gl.bindTexture(gl.TEXTURE_2D, text.texture)
    glow.use({ size, under })
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    for (let f = 0; f <= FLOORS; f++) {
      wall.use({ size, under, floor_: f / FLOORS, t })
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    }
    requestAnimationFrame(draw)
  }
  document.fonts.ready.then(() => requestAnimationFrame(draw))
} else {
  // No 3D here. The key must not speak of what nobody can see.
  document.documentElement.classList.add('flat')
  sofar.looks.works.say = 'Bold works today.'
  sofar.looks['not-yet'].say = 'Light does not yet.'
  let day
  sofar.on('day', e => (day = e.date))
  sofar.show(day)
}
