// One orb for each sentence, in 3D. It is solid when the sentence works today, and glass when it does not yet.
const gl = sofar.back.getContext('webgl')
const SHADER = `precision highp float;
uniform vec2 size; uniform vec2 look; uniform float t; uniform vec4 orb[7]; uniform vec4 paint[7]; uniform float lit[7];
float speck(vec2 p) { vec2 c = floor(p), f = fract(p) - .5; float h = fract(sin(dot(c, vec2(12.9, 78.2))) * 43758.5); return h > .975 ? smoothstep(.16, .0, length(f)) * (.6 + .4 * sin(t * .8 + h * 900.)) : 0.; }
void main() {
  vec2 p = (gl_FragCoord.xy * 2. - size) / size.y;
  vec3 eye = vec3(look * .5, 11.), ray = normalize(vec3(p - look * .12, -3.96)), sun = normalize(vec3(-.5, .8, .6));
  vec3 c = mix(vec3(.012, .02, .055), vec3(.06, .04, .14), smoothstep(-1.2, 1.4, p.y + p.x * .3)) + speck(p * 26. + look) * .8;
  float near = 1e4;
  for (int i = 0; i < 7; i++) {
    if (orb[i].w <= 0.) continue;
    vec3 d = eye - orb[i].xyz; float b = dot(d, ray), h = b * b - dot(d, d) + orb[i].w * orb[i].w;
    float miss = length(cross(d, ray)) / orb[i].w; c += paint[i].rgb * lit[i] * .16 * exp(-2.2 * max(0., miss - 1.));
    if (h < 0.) continue;
    float s = -b - sqrt(h); if (s < 0. || s > near) continue;
    vec3 n = normalize(d + ray * s); float rim = pow(1. + dot(n, ray), 2.5), day = max(dot(n, sun), 0.), glint = pow(max(dot(reflect(ray, n), sun), 0.), 50.);
    vec3 solid = paint[i].rgb * (.12 + .95 * day) + glint * .7 + paint[i].rgb * rim * .5, glass = c * .85 + paint[i].rgb * rim * .9 + glint * .5;
    if (lit[i] > .5) { c = solid; near = s; } else c = glass;
  }
  gl_FragColor = vec4(c, 1.);
}`
if (gl) {
  const program = gl.createProgram()
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'],
    [gl.FRAGMENT_SHADER, SHADER]
  ]) {
    const s = gl.createShader(kind)
    gl.shaderSource(s, text)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const at = Object.fromEntries(
    ['size', 'look', 't', 'orb', 'paint', 'lit'].map(n => [n, gl.getUniformLocation(program, n)])
  )
  const look = [0, 0],
    goal = [0, 0],
    grow = Array(7).fill(0)
  let open = -1
  sofar.on('move', e => {
    goal[0] = (e.x / innerWidth) * 2 - 1
    goal[1] = 1 - (e.y / innerHeight) * 2
  })
  sofar.on('open', e => {
    open = e.sentence
  })
  sofar.on('close', e => {
    if (e.depth === 1) open = -1
  })
  const rgb = s =>
    s
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(x => x / 255)
  const draw = ms => {
    const t = ms / 1000,
      wide = innerWidth / innerHeight,
      orbs = [],
      paint = [],
      lit = []
    for (let i = 0; i < 2; i++) look[i] += (goal[i] - look[i]) * 0.04
    const real = sofar.sentences.map((s, i) => ({ ...s, i })).filter(s => !s.scene)
    for (let j = 0; j < 7; j++) {
      const s = real[j]
      if (!s) {
        orbs.push(0, 0, 0, 0)
        paint.push(0, 0, 0, 0)
        lit.push(0)
        continue
      }
      grow[j] += ((s.i === open ? 1 : 0) - grow[j]) * 0.06
      // They keep to the sides, where there is no text.
      const side = j % 2 ? 1 : -1,
        a = t * 0.16 + j * 1.7,
        tint = rgb(sofar.colours[s.tone] ?? 'rgb(120,160,255)')
      orbs.push(
        side * (Math.max(0.9, wide * 2.1) + Math.sin(a) * 0.35),
        Math.cos(a * 1.3) * 0.5 + (Math.floor(j / 2) - 0.5) * -2,
        Math.sin(a * 0.7) * 0.9,
        0.52 + (j % 3) * 0.12 + grow[j] * 0.3
      )
      paint.push(...tint, 1)
      lit.push(s.works ? 1 : 0)
    }
    gl.viewport(0, 0, sofar.back.width, sofar.back.height)
    gl.uniform2f(at.size, sofar.back.width, sofar.back.height)
    gl.uniform2f(at.look, ...look)
    gl.uniform1f(at.t, t)
    gl.uniform4fv(at.orb, orbs)
    gl.uniform4fv(at.paint, paint)
    gl.uniform1fv(at.lit, lit)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}

// Sparks and one soft note where the reader touches. A full chord when the sentence works, a single low note when it does not.
const c = sofar.front.getContext('2d'),
  sparks = [],
  sound = new AudioContext()
let running = false
function note(hz, wait, loud) {
  const o = sound.createOscillator(),
    g = sound.createGain(),
    at = sound.currentTime + wait
  o.type = 'sine'
  o.frequency.value = hz
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(loud, at + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.1)
  o.connect(g).connect(sound.destination)
  o.start(at)
  o.stop(at + 1.2)
}
function fly() {
  const k = sofar.front.width / innerWidth
  c.setTransform(k, 0, 0, k, 0, 0)
  c.clearRect(0, 0, innerWidth, innerHeight)
  c.globalCompositeOperation = 'lighter'
  for (const s of sparks) {
    s.x += s.vx
    s.y += s.vy
    s.vx *= 0.95
    s.vy = s.vy * 0.95 + 0.06
    s.life -= 0.018
    c.globalAlpha = Math.max(0, s.life)
    c.fillStyle = s.colour
    c.beginPath()
    c.arc(s.x, s.y, s.r * Math.max(0, s.life), 0, 7)
    c.fill()
  }
  for (let i = sparks.length; i--;) if (sparks[i].life <= 0) sparks.splice(i, 1)
  running = sparks.length > 0
  if (running) requestAnimationFrame(fly)
}
sofar.on('open', e => {
  const base = [196, 220, 262, 294, 330, 392, 440][e.sentence % 7] * e.depth
  note(e.works ? base : base / 2, 0, 0.07)
  if (e.works) {
    note(base * 1.25, 0.06, 0.05)
    note(base * 1.5, 0.12, 0.05)
  }
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * 7,
      v = 2 + Math.random() * 7
    sparks.push({
      x: e.x,
      y: e.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: 1 + Math.random() * 3,
      life: 1,
      colour: sofar.colours[e.tone] ?? 'rgb(130,170,255)'
    })
  }
  if (!running) {
    running = true
    requestAnimationFrame(fly)
  }
})
