import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const C = {
  wall: '#f3f6f1', wall2: '#f3f6f1', floor: '#e6c9a0', plank: '#dcbb8d', oak: '#c98f55', oakDark: '#a87040',
  green: '#1c6b50', greenLight: '#2b8263', yellow: '#ffc42e', white: '#ffffff', cream: '#f4efe6', grey: '#b9c2c0',
  steel: '#cfd6d8', ink: '#26332e', leaf: '#3d8b57', sky: '#cfe9f5', coral: '#f08a5d',
}

const cache = new Map()
const mat = (color, rough = 0.75, metal = 0) => {
  const key = color + rough + metal
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }))
  return cache.get(key)
}

function box(parent, [w, h, d], [x, y, z], material, r = 0.03) {
  const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
  const m = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 4, radius) : new THREE.BoxGeometry(w, h, d), material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

function cyl(parent, [r1, r2, h], [x, y, z], material, seg = 28) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

const legs = (g, w, d, h, m, r = 0.035) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, [r, r * 0.65, h], [(sx * w) / 2, h / 2, (sz * d) / 2], m, 14)
}

function chair(color) {
  const g = new THREE.Group()
  legs(g, 0.38, 0.38, 0.44, mat(C.oak))
  box(g, [0.5, 0.08, 0.5], [0, 0.47, 0], mat(color), 0.04)
  box(g, [0.48, 0.46, 0.07], [0, 0.76, 0.23], mat(color), 0.035).rotation.x = 0.12
  return g
}

const builders = {
  bed() {
    const g = new THREE.Group()
    legs(g, 1.7, 2.1, 0.16, mat(C.oakDark), 0.05)
    box(g, [1.92, 0.2, 2.3], [0, 0.25, 0], mat(C.oak), 0.04)
    box(g, [1.98, 1.02, 0.13], [0, 0.66, -1.16], mat(C.oak), 0.05)
    box(g, [1.8, 0.26, 2.16], [0, 0.46, 0.02], mat(C.white, 0.9), 0.1)
    box(g, [1.88, 0.15, 1.4], [0, 0.58, 0.42], mat(C.yellow, 0.95), 0.07)
    box(g, [1.9, 0.09, 0.32], [0, 0.65, -0.24], mat(C.cream, 0.95), 0.045)
    for (const x of [-0.44, 0.44]) {
      box(g, [0.74, 0.18, 0.44], [x, 0.7, -0.8], mat(C.white, 0.95), 0.09).rotation.x = 0.32
    }
    box(g, [0.5, 0.15, 0.32], [0, 0.78, -0.56], mat(C.green, 0.95), 0.07).rotation.x = 0.5
    g.position.set(-2.55, 0, -2)
    return g
  },
  wardrobe() {
    const g = new THREE.Group()
    box(g, [1.35, 0.1, 0.58], [0, 0.05, 0], mat(C.oakDark), 0.02)
    box(g, [1.42, 2.1, 0.64], [0, 1.15, 0], mat(C.oak), 0.03)
    for (const x of [-0.35, 0.35]) {
      box(g, [0.67, 2, 0.04], [x, 1.15, 0.33], mat(C.cream, 0.7), 0.015)
      box(g, [0.03, 0.42, 0.04], [x > 0 ? 0.08 : -0.08, 1.15, 0.37], mat(C.oakDark), 0.012)
    }
    box(g, [0.55, 0.22, 0.4], [-0.3, 2.31, 0], mat('#e0b57c', 0.95), 0.03)
    g.position.set(-0.45, 0, -2.88)
    return g
  },
  desk() {
    const g = new THREE.Group()
    legs(g, 1.2, 0.5, 0.72, mat(C.oakDark))
    box(g, [1.4, 0.07, 0.68], [0, 0.75, 0], mat(C.oak), 0.025)
    box(g, [0.44, 0.17, 0.56], [0.42, 0.63, 0], mat(C.cream), 0.02)
    box(g, [0.5, 0.02, 0.32], [-0.12, 0.8, 0.02], mat(C.steel, 0.4, 0.4), 0.01)
    box(g, [0.5, 0.33, 0.02], [-0.12, 0.96, -0.16], mat(C.ink, 0.4), 0.01).rotation.x = -0.18
    cyl(g, [0.09, 0.1, 0.03], [0.48, 0.8, -0.12], mat(C.ink))
    cyl(g, [0.012, 0.012, 0.42], [0.48, 1.0, -0.12], mat(C.ink), 8)
    cyl(g, [0.06, 0.14, 0.17], [0.48, 1.24, -0.12], mat(C.yellow, 0.6))
    const c = chair(C.green)
    c.position.set(-0.1, 0, 0.72)
    c.rotation.y = 0.25
    g.add(c)
    g.position.set(1.38, 0, -2.82)
    return g
  },
  fridge() {
    const g = new THREE.Group()
    const s = mat('#dfe7e6', 0.35, 0.15)
    box(g, [0.82, 0.08, 0.6], [0, 0.04, 0], mat(C.ink), 0.01)
    box(g, [0.88, 1.95, 0.7], [0, 1.05, 0], s, 0.05)
    box(g, [0.86, 1.18, 0.07], [0, 0.68, 0.37], s, 0.03)
    box(g, [0.86, 0.68, 0.07], [0, 1.65, 0.37], s, 0.03)
    box(g, [0.035, 0.5, 0.05], [-0.34, 0.9, 0.43], mat(C.ink, 0.4), 0.015)
    box(g, [0.035, 0.32, 0.05], [-0.34, 1.56, 0.43], mat(C.ink, 0.4), 0.015)
    g.position.set(3.55, 0, -2.84)
    return g
  },
  washer() {
    const g = new THREE.Group()
    box(g, [0.82, 0.95, 0.74], [0, 0.5, 0], mat(C.white, 0.35), 0.05)
    box(g, [0.76, 0.14, 0.02], [0, 0.86, 0.37], mat('#e3eaea', 0.4), 0.008)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 16, 44), mat(C.steel, 0.3, 0.5))
    ring.position.set(0, 0.45, 0.38)
    g.add(ring)
    const glass = cyl(g, [0.235, 0.235, 0.03], [0, 0.45, 0.375], mat('#6f9db0', 0.15, 0.1), 40)
    glass.rotation.x = Math.PI / 2
    const dial = cyl(g, [0.045, 0.045, 0.04], [0.24, 0.86, 0.39], mat(C.ink, 0.4))
    dial.rotation.x = Math.PI / 2
    box(g, [0.44, 0.13, 0.34], [0, 1.04, 0], mat(C.yellow, 0.95), 0.05)
    box(g, [0.4, 0.11, 0.32], [0.01, 1.16, 0], mat(C.white, 0.95), 0.05)
    g.rotation.y = Math.PI / 2
    g.position.set(-3.76, 0, 2.72)
    return g
  },
  sofa() {
    const g = new THREE.Group()
    const s = new THREE.Group()
    const f = mat(C.green, 0.95)
    const f2 = mat(C.greenLight, 0.95)
    legs(s, 1.95, 0.66, 0.17, mat(C.oak), 0.04)
    box(s, [2.2, 0.26, 0.88], [0, 0.29, 0], f, 0.08)
    box(s, [2.2, 0.66, 0.26], [0, 0.62, -0.33], f, 0.11)
    for (const x of [-1.03, 1.03]) box(s, [0.24, 0.5, 0.9], [x, 0.46, 0], f, 0.1)
    for (const x of [-0.6, 0, 0.6]) {
      box(s, [0.59, 0.2, 0.66], [x, 0.49, 0.09], f2, 0.08)
      box(s, [0.58, 0.42, 0.18], [x, 0.75, -0.17], f2, 0.08).rotation.x = -0.14
    }
    box(s, [0.42, 0.4, 0.15], [-0.7, 0.75, 0.04], mat(C.yellow, 0.95), 0.07).rotation.set(-0.25, 0.25, 0.08)
    box(s, [0.38, 0.36, 0.14], [0.72, 0.74, 0.04], mat(C.cream, 0.95), 0.07).rotation.set(-0.25, -0.2, -0.06)
    s.rotation.y = Math.PI / 2
    s.position.set(-3.6, 0, 0.92)
    g.add(s)
    const rug = cyl(g, [0.98, 0.98, 0.02], [-1.92, 0.012, 0.95], mat('#f7ead0', 1), 60)
    rug.castShadow = false
    cyl(g, [0.46, 0.46, 0.06], [-1.95, 0.42, 0.95], mat(C.oak), 48)
    for (const a of [0, 2.1, 4.2]) cyl(g, [0.03, 0.022, 0.4], [-1.95 + Math.cos(a) * 0.29, 0.2, 0.95 + Math.sin(a) * 0.29], mat(C.oakDark), 12)
    box(g, [0.27, 0.05, 0.2], [-2.05, 0.475, 0.87], mat(C.coral), 0.015).rotation.y = 0.4
    cyl(g, [0.055, 0.045, 0.1], [-1.78, 0.5, 1.07], mat(C.white, 0.4))
    return g
  },
  dining() {
    const g = new THREE.Group()
    cyl(g, [0.68, 0.68, 0.06], [0, 0.75, 0], mat(C.white, 0.5), 60)
    cyl(g, [0.055, 0.075, 0.7], [0, 0.38, 0], mat(C.oak))
    cyl(g, [0.36, 0.4, 0.05], [0, 0.03, 0], mat(C.oak), 44)
    cyl(g, [0.08, 0.055, 0.2], [0, 0.88, 0], mat(C.yellow, 0.5))
    for (const a of [0, 1.3, 2.6, 3.9, 5.2]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), mat(C.leaf, 0.9))
      l.scale.set(0.65, 1.5, 0.35)
      l.position.set(Math.cos(a) * 0.09, 1.08, Math.sin(a) * 0.09)
      l.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.5)
      l.castShadow = true
      g.add(l)
    }
    const a = chair(C.yellow)
    a.position.set(-0.95, 0, 0.1)
    a.rotation.y = -Math.PI / 2
    const b = chair(C.yellow)
    b.position.set(0.95, 0, -0.05)
    b.rotation.y = Math.PI / 2
    g.add(a, b)
    g.position.set(1.9, 0, 0.95)
    return g
  },
  ac() {
    const g = new THREE.Group()
    box(g, [1.15, 0.34, 0.25], [0, 0, 0], mat(C.white, 0.4), 0.07)
    box(g, [1, 0.035, 0.03], [0, -0.1, 0.12], mat(C.grey, 0.5), 0.01)
    box(g, [0.09, 0.02, 0.01], [0.42, 0.05, 0.127], mat(C.leaf, 0.5), 0.004)
    g.position.set(-2.55, 2.42, -3.13)
    return g
  },
}

function shell(scene) {
  const g = new THREE.Group()
  box(g, [8.7, 0.24, 6.9], [0, -0.125, 0], mat(C.floor, 0.7), 0.05)
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(8.52, 0.41), mat(C.plank, 0.7))
    p.rotation.x = -Math.PI / 2
    p.position.set(0.07, 0.004, -2.95 + i * 0.82)
    p.receiveShadow = true
    g.add(p)
  }
  // The back wall is built around the window opening.
  const w = mat(C.wall, 0.95)
  box(g, [8.7, 0.98, 0.14], [0, 0.49, -3.33], w, 0)
  box(g, [8.7, 0.55, 0.14], [0, 2.72, -3.33], w, 0)
  box(g, [4.95, 1.5, 0.14], [-1.875, 1.72, -3.33], w, 0)
  box(g, [2.05, 1.5, 0.14], [3.325, 1.72, -3.33], w, 0)
  box(g, [1.7, 1.48, 0.03], [1.45, 1.71, -3.37], mat(C.sky, 0.3), 0.005).castShadow = false
  for (const x of [0.62, 1.45, 2.28]) box(g, [0.05, 1.48, 0.1], [x, 1.71, -3.31], mat(C.white, 0.6), 0.01)
  for (const y of [0.98, 2.44]) box(g, [1.75, 0.06, 0.16], [1.45, y, -3.29], mat(C.white, 0.6), 0.01)
  box(g, [0.14, 3, 6.8], [-4.28, 1.5, 0], mat(C.wall2, 0.95), 0)
  box(g, [0.03, 0.8, 0.62], [-4.19, 1.75, 0.55], mat(C.oak), 0.01)
  box(g, [0.03, 0.7, 0.52], [-4.18, 1.75, 0.55], mat(C.white), 0.005)
  const sun = cyl(g, [0.14, 0.14, 0.02], [-4.16, 1.8, 0.55], mat(C.yellow), 36)
  sun.rotation.z = Math.PI / 2
  box(g, [0.03, 0.56, 0.44], [-4.19, 1.68, 1.35], mat(C.oak), 0.01)
  box(g, [0.03, 0.47, 0.35], [-4.18, 1.68, 1.35], mat('#bfe0cf'), 0.005)
  // Plant
  cyl(g, [0.2, 0.15, 0.36], [3.72, 0.18, 2.6], mat(C.white, 0.6))
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(i % 2 ? C.leaf : '#2f7a4c', 0.85))
    l.scale.set(0.5, 1.7, 0.18)
    l.position.set(3.72 + Math.cos(a) * 0.18, 0.66 + (i % 3) * 0.17, 2.6 + Math.sin(a) * 0.18)
    l.rotation.set(Math.sin(a) * 0.55, -a, -Math.cos(a) * 0.55)
    l.castShadow = true
    g.add(l)
  }
  scene.add(g)
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3)

export function createRoom(canvas, initial) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()

  const sun = new THREE.DirectionalLight('#fff4e0', 2.3)
  sun.position.set(5.5, 9, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 5
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 })
  scene.add(sun)

  const fill = new THREE.DirectionalLight('#ffffff', 0.7)
  fill.position.set(9, 4, 1)
  scene.add(fill)

  shell(scene)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)

  const items = {}
  for (const id of Object.keys(builders)) {
    const group = builders[id]()
    const on = initial.includes(id)
    group.visible = on
    scene.add(group)
    items[id] = { group, y: group.position.y, on, p: on ? 1 : 0 }
  }

  const look = { x: 0, y: 0, tx: 0, ty: 0 }
  let raf = 0
  let last = 0
  let disposed = false

  function frame(now) {
    raf = 0
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    let busy = false
    for (const it of Object.values(items)) {
      const target = it.on ? 1 : 0
      if (it.p !== target) {
        it.p = reduced ? target : THREE.MathUtils.clamp(it.p + (it.on ? dt * 2.2 : -dt * 4), 0, 1)
        const e = easeOut(it.p)
        it.group.visible = it.p > 0
        it.group.position.y = it.y + (1 - e) * 1.1
        it.group.scale.setScalar(0.6 + 0.4 * e)
        busy ||= it.p !== target
      }
    }
    look.x += (look.tx - look.x) * 0.08
    look.y += (look.ty - look.y) * 0.08
    if (Math.abs(look.tx - look.x) + Math.abs(look.ty - look.y) > 0.002) busy = true
    const a = 0.7 + look.x * 0.16
    const el = 0.6 + look.y * 0.06
    camera.position.set(Math.sin(a) * Math.cos(el) * 20, Math.sin(el) * 20, Math.cos(a) * Math.cos(el) * 20)
    camera.lookAt(0, 0.98, 0)
    renderer.render(scene, camera)
    if (busy) request()
  }
  function request() {
    if (!raf && !disposed) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const halfW = Math.max(5.75, (4.75 * w) / h)
    camera.left = -halfW
    camera.right = halfW
    camera.top = (halfW * h) / w
    camera.bottom = (-halfW * h) / w
    camera.updateProjectionMatrix()
    request()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  const move = (e) => {
    if (reduced || e.pointerType === 'touch') return
    const r = canvas.getBoundingClientRect()
    look.tx = ((e.clientX - r.left) / r.width) * 2 - 1
    look.ty = ((e.clientY - r.top) / r.height) * 2 - 1
    request()
  }
  const leave = () => {
    look.tx = look.ty = 0
    request()
  }
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)

  return {
    set(ids) {
      for (const [id, it] of Object.entries(items)) it.on = ids.includes(id)
      request()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      scene.traverse((o) => o.geometry?.dispose())
      scene.environment?.dispose()
      cache.forEach((m) => m.dispose())
      cache.clear()
      renderer.dispose()
    },
  }
}
