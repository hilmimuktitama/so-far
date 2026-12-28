// One floating island for each sentence. It grows with real progress: a sketch, bare rock, grass, trees and a dark house. The lights go on when people can use it.
import * as THREE from 'three'

const renderer = new THREE.WebGLRenderer({ canvas: sofar.back, alpha: true, antialias: true })
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200),
  rest = new THREE.Vector3(0, 1, 26),
  goal = rest.clone(),
  pointer = { x: 0, y: 0 }
const sun = new THREE.DirectionalLight('#ffd9b0', 2.4)
sun.position.set(-6, 9, 8)
scene.add(new THREE.HemisphereLight('#a9b8ff', '#4a2f55', 1.6), sun)

const paint = (color, more) => new THREE.MeshStandardMaterial({ color, flatShading: true, ...more })
const part = (shape, look, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(shape, look)
  m.position.set(x, y, z)
  return m
}
function island({ level, tone }) {
  const g = new THREE.Group(),
    rock = new THREE.ConeGeometry(2, 2.8, 9, 3)
  rock.rotateX(Math.PI)
  g.add(
    part(
      rock,
      level
        ? paint('#6d5a72')
        : new THREE.MeshBasicMaterial({ color: '#8f9ad6', wireframe: true, transparent: true, opacity: 0.45 }),
      0,
      -1.4
    )
  )
  if (level >= 2)
    g.add(part(new THREE.CylinderGeometry(2.05, 1.95, 0.35, 9), paint(level === 4 ? '#79c267' : '#5f7f6a'), 0, 0.1))
  if (level >= 3) {
    const lit = level === 4,
      glow = paint(lit ? '#ffe08a' : '#2b2740', lit ? { emissive: '#ffb937', emissiveIntensity: 2 } : {})
    for (const [x, z, s] of [
      [-1.1, 0.3, 1],
      [-0.7, -0.9, 0.8],
      [1.2, -0.6, 0.9]
    ])
      g.add(part(new THREE.ConeGeometry(0.38 * s, 1.3 * s, 6), paint('#2f7d5b'), x, 0.3 + 0.65 * s, z))
    const roof = part(new THREE.ConeGeometry(0.85, 0.7, 4), paint('#c4574e'), 0.25, 1.5, 0.4)
    roof.rotation.y = Math.PI / 4
    g.add(
      part(new THREE.BoxGeometry(1, 0.9, 1), paint('#efe3d0'), 0.25, 0.7, 0.4),
      roof,
      part(new THREE.PlaneGeometry(0.35, 0.4), glow, 0.25, 0.7, 0.91)
    )
    if (lit) {
      const lamp = new THREE.PointLight('#ffbf55', 14, 7)
      lamp.position.set(0.25, 0.9, 1.8)
      g.add(lamp)
    }
  }
  // What stops a sentence, or could go wrong, circles its island.
  if (tone) {
    const ring = part(
      new THREE.TorusGeometry(2.7, 0.05, 6, 60),
      new THREE.MeshBasicMaterial({ color: sofar.colours[tone] })
    )
    ring.rotation.x = 1.35
    g.add(ring)
  }
  return g
}

let islands = []
sofar.on('day', ({ sentences }) => {
  islands.forEach(i => scene.remove(i.g))
  islands = sentences.flatMap((s, n) => (s.scene ? [] : [{ n, g: island(s) }]))
  islands.forEach(({ g }) => scene.add(g))
  place()
})
// The text keeps the left side. On a small screen the islands float far behind it.
function place() {
  const w = innerWidth,
    wide = w >= 960,
    rows = Math.ceil(islands.length / 2)
  renderer.setSize(w, innerHeight, false)
  camera.aspect = w / innerHeight
  camera.updateProjectionMatrix()
  const right = Math.tan(Math.PI / 9) * rest.z * camera.aspect
  islands.forEach((i, k) => {
    i.at = wide
      ? new THREE.Vector3(
          right * (k % 2 ? 0.82 : 0.5),
          1.6 + (rows - 1) * 2.9 - Math.floor(k / 2) * 5.8 - (k % 2) * 1.6,
          0
        )
      : new THREE.Vector3((k % 2 ? 1 : -1) * right * 0.5, 5 - k * 3.4, -14)
  })
}
addEventListener('resize', place)
sofar.on('move', e => {
  pointer.x = e.x / innerWidth - 0.5
  pointer.y = e.y / innerHeight - 0.5
})
sofar.on('open', e => {
  const i = islands.find(i => i.n === e.sentence)
  if (!i) return
  goal.set(i.at.x * 0.25, rest.y + i.at.y * 0.3, 21)
  i.spin = 9
})
sofar.on('close', e => {
  if (e.depth === 1) goal.copy(rest)
})

let last = 0
renderer.setAnimationLoop(t => {
  const step = Math.min((t - last) / 1000, 0.05)
  last = t
  islands.forEach((i, k) => {
    i.spin = (i.spin ?? 0) * (1 - 2 * step)
    i.g.rotation.y += (0.18 + i.spin) * step
    i.g.position.copy(i.at)
    i.g.position.y += Math.sin(t / 1300 + k * 2) * 0.25
  })
  camera.position.lerp(goal, 2.5 * step)
  camera.position.x += pointer.x * step * 2
  camera.position.y -= pointer.y * step * 2
  camera.rotation.set(0, 0, 0)
  renderer.render(scene, camera)
})
