// Every sentence is made of balloons. They fill as the work gets on, and float when people can use it.
import { buffer, CELLS, letters, NOISE, program } from './letters.mjs'

const gl = sofar.back.getContext('webgl2', { antialias: false, alpha: false })
if (gl) {
  const text = letters(gl),
    own = buffer(gl)
  const sky = program(
    gl,
    'void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0., 1.); }',
    `uniform vec2 size; uniform float t, down; out vec4 c; ${NOISE}
    void main() { vec2 p = gl_FragCoord.xy / size.y; p.y -= down * .15; float high = gl_FragCoord.y / size.y, n = cloud(p * vec2(2.2, 3.6) + vec2(t * .012, 0.)), puff = smoothstep(.5, .74, n);
      vec3 blue = mix(vec3(.66, .88, .99), vec3(.2, .56, .93), high); c = vec4(mix(blue, mix(vec3(.86, .93, 1.), vec3(1.), smoothstep(.5, .9, n + .1)), puff * .9), 1.); }`
  )
  const skin = program(
    gl,
    `in vec3 box; in vec2 cell; in vec4 own; uniform vec2 size, hand; uniform float t; out vec2 uv; out vec4 me; out vec2 q;
    void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = k; uv = (cell + k) / ${CELLS}; me = own; float air = smoothstep(.8, 1., own.x), a = own.w * 40.;
      vec2 mid = box.xy + box.z * .5, away = mid - hand; float near = exp(-dot(away, away) / (box.z * box.z * 1.6));
      vec2 o = (k - .5) * box.z * (1. + .05 * air + own.y * .28); float r = sin(t * .9 + a) * .05 * air + own.y * sin(t * 24. + a) * .22 + near * air * .16 * sign(away.x); o = mat2(cos(r), sin(r), -sin(r), cos(r)) * o;
      mid += air * vec2(sin(t * .7 + a) * .012, sin(t * 1.1 + a * 1.7) * .035) * box.z + near * air * normalize(away + .001) * box.z * .1; mid.y -= own.y * air * box.z * .22;
      gl_Position = vec4((mid + o) / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`,
    `uniform sampler2D map; uniform float t; in vec2 uv, q; in vec4 me; out vec4 c; ${NOISE}
    vec3 around(vec3 d) { vec3 s = mix(vec3(.93, .97, 1.), vec3(.25, .58, .95), smoothstep(-.1, .9, d.y)); s = mix(s, vec3(1., .72, .82), smoothstep(.1, -.8, d.y)); return s; }
    void main() { vec4 g = texture(map, uv); if (g.r < .02) discard; float air = clamp(me.x, 0., 1.), full = smoothstep(.8, 1., air), h = sqrt(2. * max(g.g, 0.)); vec2 slope = g.ba;
      vec2 w = q * 26. + me.w * 90.; float fold = 1. - full; vec2 crease = vec2(noise(w + vec2(.4, 0.)) - noise(w - vec2(.4, 0.)), noise(w + vec2(0., .4)) - noise(w - vec2(0., .4)));
      vec3 n = normalize(vec3(-slope.x * mix(.2 + .3 * air, 1., full) - crease.x * fold * 5., slope.y * mix(.2 + .3 * air, 1., full) + crease.y * fold * 5., h * mix(1.3, .8, full) + .4)), sun = normalize(vec3(-.45, .8, .55)), eye = vec3(0., 0., 1.);
      float lit = dot(n, sun) * .5 + .5, rim = pow(1. - n.z, 2.2), shine = pow(max(dot(reflect(-sun, n), eye), 0.), 60.), window = smoothstep(.8, .92, dot(reflect(-eye, n), normalize(vec3(.6, .55, .5))));
      vec3 pink = mix(vec3(.78, .02, .3), vec3(1., .3, .58), lit * lit), tight = pink * (.62 + .55 * lit) + around(reflect(-eye, n)) * (.1 + .5 * rim) + shine * .95 + window * .3;
      vec3 loose = mix(vec3(.80, .36, .52), vec3(.98, .68, .78), lit) + shine * .12; float seam = smoothstep(9., 1., h) * .18;
      vec3 col = mix(loose - seam, tight, full); c = vec4(col, 1.) * smoothstep(.25, .75, g.r) * me.z; }`
  )
  sofar.on('day', e => text.read(e.sentences))
  sofar.on('open', e => {
    for (const l of text.list) if (l.n === e.sentence) l.hit = e.depth === 1 ? 1 : 0.3
  })
  const hand = [-9e3, -9e3]
  sofar.on('move', e => {
    hand[0] = e.x
    hand[1] = e.y
  })
  let last = 0
  const draw = ms => {
    const t = ms / 1000,
      step = Math.min(t - last, 0.05),
      size = [innerWidth, innerHeight]
    last = t
    text.place(step)
    const n = text.fill(own.data)
    own.send(n)
    gl.viewport(0, 0, sofar.back.width, sofar.back.height)
    gl.disable(gl.BLEND)
    own.each(0)
    sky.use({ size: [sofar.back.width, sofar.back.height], t, down: scrollY / innerHeight })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    own.each(1)
    gl.bindTexture(gl.TEXTURE_2D, text.texture)
    skin.use({ size, hand, t })
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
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
