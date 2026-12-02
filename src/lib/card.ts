import { CanvasTexture, Clock, Color, DataTexture, DirectionalLight, Group, Mesh, MeshBasicMaterial, NearestFilter, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RGBAFormat, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three'
import { Disc } from './record'
import { Sleeve } from './sleeve'
import { studio, target } from './stage'
import type { Pose } from './stage'
import { views } from './views'
import type { View } from './views'
import { image } from './palette'
import { digits } from './stats'
import type { Total } from './stats'
import { pick } from './faces'
import type { Face } from './faces'

const PERIOD = 12

const VERT = `
varying vec2 v_uv;
void main() {
  v_uv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FRAG = `
precision highp float;
uniform sampler2D u_bayer;
uniform vec3 u_tint;
uniform vec3 u_disc;
uniform vec2 u_size;
uniform float u_time;
varying vec2 v_uv;

float field(vec2 p, float t) {
  float v = sin(p.x * 1.6 + t) * 0.26;
  v += sin(p.y * 1.3 - t) * 0.24;
  v += sin((p.x * 0.8 + p.y * 1.2) - t * 2.0) * 0.18;
  v += sin(length(p * 1.1) - t * 3.0) * 0.16;
  return clamp(v + 0.5, 0.0, 1.0);
}

void main() {
  float asp = u_size.x / u_size.y;
  vec2 p = vec2((v_uv.x - 0.5) * asp, v_uv.y - 0.5);
  vec2 grid = u_size / max(4.0, u_size.y / 200.0) + vec2(sin(u_time) * 1.2, cos(u_time) * 1.2);
  vec2 cell = v_uv * grid;
  vec2 id = floor(cell);
  vec2 spot = (id + 0.5) / grid;
  vec2 q = vec2((spot.x - 0.5) * asp, spot.y - 0.5);
  float v = field(q, u_time);
  float b = texture2D(u_bayer, (mod(id, 4.0) + 0.5) / 4.0).r;
  vec2 gap = fract(cell) - 0.5;
  float dot = step(max(abs(gap.x), abs(gap.y)), 0.16 + 0.28 * v);
  float lit = step(b, v) * dot;
  float amp = 0.15 + 0.5 * smoothstep(0.1, 0.75, v);
  float halo = smoothstep(u_disc.z, u_disc.z * 0.15, length(q - u_disc.xy));
  float vig = smoothstep(1.05, 0.12, length(p * vec2(0.82, 0.72)));
  vec3 base = vec3(0.028, 0.028, 0.034);
  vec3 col = mix(base, u_tint, lit * amp * (0.3 + 0.55 * vig));
  col += u_tint * halo * 0.035;
  col *= mix(0.45, 1.0, vig);
  gl_FragColor = vec4(col, 1.0);
}
`

function bayer() {
  const grid = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  const data = new Uint8Array(16 * 4)
  grid.forEach((value, index) => {
    const level = Math.round((value / 16) * 255)
    data[index * 4] = level
    data[index * 4 + 1] = level
    data[index * 4 + 2] = level
    data[index * 4 + 3] = 255
  })
  const tex = new DataTexture(data, 4, 4, RGBAFormat)
  tex.magFilter = NearestFilter
  tex.minFilter = NearestFilter
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.needsUpdate = true
  return tex
}

function tier(color: number, level: number) {
  const r = (color >> 16) & 255
  const g = (color >> 8) & 255
  const b = color & 255
  const top = Math.max(r, g, b, 1)
  return new Color().setRGB((r * level) / top, (g * level) / top, (b * level) / top)
}

const STRETCH = ['ultra-expanded', 'extra-expanded', 'expanded', 'semi-expanded', 'normal']
const WIDE = 1.26

let ruler: HTMLSpanElement | null = null

function measure(text: string, size: number, weight: number, stack: string, wide: string) {
  if (!ruler) {
    ruler = document.createElement('span')
    ruler.style.cssText = 'position:absolute;top:-9999px;left:-9999px;visibility:hidden;white-space:pre'
    document.body.appendChild(ruler)
  }
  ruler.style.fontFamily = stack
  ruler.style.fontSize = `${size}px`
  ruler.style.fontWeight = `${weight}`
  ruler.style.fontStretch = wide
  ruler.textContent = text
  return ruler.getBoundingClientRect().width
}

function style(ctx: CanvasRenderingContext2D, size: number, weight: number, stack: string, wide = 'normal') {
  ctx.font = `${weight} ${size}px ${stack}`
  ;(ctx as unknown as { fontStretch: string }).fontStretch = wide
}

function spread(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number) {
  let at = x
  for (const char of text) {
    ctx.fillText(char, at, y)
    at += ctx.measureText(char).width + gap
  }
}

function place(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: number, stack: string, max: number) {
  if (!text) return
  let wide = STRETCH[STRETCH.length - 1]
  for (const value of STRETCH) {
    if (measure(text, size, weight, stack, value) <= max * 0.97) {
      wide = value
      break
    }
  }
  style(ctx, size, weight, stack, wide)
  ctx.textAlign = 'left'
  ctx.fillText(text, x, y)
}

function stretch(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: number, stack: string) {
  style(ctx, size, weight, stack)
  const base = ctx.measureText(text).width || 1
  ctx.save()
  ctx.textAlign = 'left'
  ctx.translate(x - base * WIDE, y)
  ctx.scale(WIDE, 1)
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function clip(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > max) out = out.slice(0, -1)
  return `${out}…`
}

function mark(ctx: CanvasRenderingContext2D, path: string, x: number, y: number, size: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = color
  ctx.fill(new Path2D(path))
  ctx.restore()
}

function rows(list: string[]) {
  return list.length > 5 ? [...list.slice(0, 4), `+${list.length - 4} MORE`] : list
}

const BOX = 0.46
const TOP = 0.02

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)
const KEYS = Object.keys(target(views[0])) as (keyof Pose)[]

function resize(canvas: HTMLCanvasElement, map: CanvasTexture, w: number, h: number) {
  if (canvas.width === w && canvas.height === h) return
  canvas.width = w
  canvas.height = h
  map.dispose()
  map.needsUpdate = true
}

export class Card {
  readonly canvas: HTMLCanvasElement
  cap = Infinity
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.1, 60)
  private field: ShaderMaterial
  private rig = new Group()
  private disc = new Disc()
  private sleeve = new Sleeve()
  private now: Pose
  private goal: Pose
  private base: View = views[0]
  private drag: { x: number; y: number } | null = null
  private text: Mesh
  private paper: HTMLCanvasElement
  private papermap: CanvasTexture
  private hue = 0x5c5f70
  private face: Face = pick('strich')
  private total: Total = { minutes: 0, genre: '', songs: [], artists: [], services: [] }
  private labelsize = 1600
  private aspect = 9 / 16
  private clock = new Clock()
  private time = 0
  private turn = 0
  private spun = true
  private busy = false
  private watcher: ResizeObserver
  private holder: HTMLElement
  private art: ReturnType<typeof image> | null = null

  constructor(holder: HTMLElement) {
    this.holder = holder
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.setClearColor(0x08080a, 1)
    this.canvas = this.renderer.domElement
    holder.appendChild(this.canvas)

    const env = studio()
    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(env, 0.03).texture
    pmrem.dispose()
    env.traverse((item) => {
      if (!(item instanceof Mesh)) return
      item.geometry.dispose()
      const mats = Array.isArray(item.material) ? item.material : [item.material]
      mats.forEach((mat) => mat.dispose())
    })
    this.scene.environmentIntensity = 1.1

    const key = new DirectionalLight(0xffffff, 0.9)
    key.position.set(-2, 3, 5)
    const fill = new DirectionalLight(0xbfd4ff, 0.25)
    fill.position.set(3, -1, 3)

    this.field = new ShaderMaterial({
      uniforms: {
        u_bayer: { value: bayer() },
        u_tint: { value: tier(this.hue, 0.42) },
        u_disc: { value: new Vector3(0, 0, 0.175) },
        u_size: { value: new Vector2(1080, 1920) },
        u_time: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    })
    const sky = new Mesh(new PlaneGeometry(2, 2), this.field)
    sky.frustumCulled = false
    sky.renderOrder = 0

    this.paper = document.createElement('canvas')
    this.paper.width = 900
    this.paper.height = 1600
    this.papermap = new CanvasTexture(this.paper)
    this.papermap.colorSpace = SRGBColorSpace
    this.text = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.papermap, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    this.text.renderOrder = 3

    this.disc.renderOrder = 1
    this.sleeve.renderOrder = 1
    this.rig.rotation.order = 'YXZ'
    this.rig.add(this.sleeve, this.disc)
    this.now = target(views[0])
    this.goal = { ...this.now }
    this.camera.position.z = 10
    this.camera.add(this.text)
    this.scene.add(sky, this.rig, this.camera, key, fill)
    this.canvas.addEventListener('pointerdown', this.down)
    this.canvas.addEventListener('pointermove', this.move)
    this.canvas.addEventListener('pointerup', this.up)
    this.canvas.addEventListener('pointercancel', this.up)
    this.canvas.addEventListener('wheel', this.wheel, { passive: false })
    this.canvas.addEventListener('dblclick', this.reset)

    this.watcher = new ResizeObserver(this.resize)
    this.watcher.observe(holder)
    this.resize()
    this.shape()
    this.write()
    document.fonts.load(`400 64px 'Strichpunkt Sans'`).then(() => this.write()).catch(() => {})
    this.renderer.setAnimationLoop(this.tick)
  }

  paint(img: HTMLImageElement, color: number) {
    this.hue = color
    const art = image(img)
    this.disc.paint(art, color)
    this.disc.finish('color')
    this.sleeve.paint(art, color)
    this.art?.dispose()
    this.art = art
    this.field.uniforms.u_tint.value.copy(tier(color, 0.42))
  }

  stats(total: Total) {
    this.total = total
    this.write()
  }

  typeface(key: string) {
    this.face = pick(key)
    this.write()
    document.fonts.load(`400 64px 'Strichpunkt Sans'`).then(() => this.write()).catch(() => {})
  }

  play(on: boolean) {
    this.spun = on
  }

  view(key: string) {
    const found = views.find((item) => item.key === key)
    if (!found) return
    this.base = found
    this.goal = target(found)
  }

  frame(width: number, height: number) {
    this.aspect = width / height
    this.shape()
    this.write()
  }

  size(width: number, height: number) {
    this.busy = true
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.aspect = width / height
    this.shape()
    this.labelsize = Math.min(height, 2160)
    this.write()
  }

  restore() {
    this.busy = false
    this.cap = Infinity
    this.labelsize = 1600
    this.resize()
    this.write()
  }

  rewind() {
    this.time = 0
    this.turn = 0
    this.clock.getDelta()
  }

  span(loops: number) {
    return loops * 4
  }

  turned() {
    return this.time
  }

  draw() {
    this.renderer.render(this.scene, this.camera)
  }

  destroy() {
    this.renderer.setAnimationLoop(null)
    this.watcher.disconnect()
    this.renderer.dispose()
    this.scene.traverse((item) => {
      if (!(item instanceof Mesh)) return
      item.geometry.dispose()
      const mats = Array.isArray(item.material) ? item.material : [item.material]
      mats.forEach((mat) => mat.dispose())
    })
    this.canvas.removeEventListener('pointerdown', this.down)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointerup', this.up)
    this.canvas.removeEventListener('pointercancel', this.up)
    this.canvas.removeEventListener('wheel', this.wheel)
    this.canvas.removeEventListener('dblclick', this.reset)
    this.papermap.dispose()
    this.art?.dispose()
    this.field.dispose()
    this.disc.dispose()
    this.sleeve.dispose()
    this.scene.environment?.dispose()
    this.canvas.remove()
  }

  private shape() {
    const a = this.aspect
    const tan = Math.tan((this.camera.fov * Math.PI) / 360)
    this.camera.aspect = a
    this.camera.updateProjectionMatrix()
    const view = 2 * tan
    this.text.position.set(0, 0, -1)
    this.text.scale.set(view * a, view, 1)
    const size = this.field.uniforms.u_size.value as Vector2
    size.set(this.canvas.width || 1080, this.canvas.height || 1920)
    const disc = this.field.uniforms.u_disc.value as Vector3
    disc.set(0, 0.5 - (TOP + BOX / 2), BOX * 0.5)
  }

  private apply() {
    const a = this.aspect
    const tan = Math.tan((this.camera.fov * Math.PI) / 360)
    const pose = this.now
    const high = (Math.max(pose.high / BOX, pose.wide / a) * 1.06) / Math.max(pose.zoom, 0.01)
    this.camera.position.z = high / (2 * tan)
    this.camera.updateProjectionMatrix()
    this.rig.rotation.set(pose.pitch, pose.yaw, pose.roll)
    this.rig.position.set(pose.ox, pose.oy + (0.5 - (TOP + BOX / 2)) * high, 0)
    this.disc.position.set(pose.dx, pose.dy, 0)
    this.sleeve.position.set(pose.sx, pose.sy, 0)
    this.sleeve.scale.setScalar(Math.max(pose.show, 0.001))
    this.sleeve.visible = pose.show > 0.01
  }

  private write() {
    const h = this.labelsize
    const w = Math.max(512, Math.round(h * this.aspect))
    resize(this.paper, this.papermap, w, h)
    const ctx = this.paper.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    const total = this.total
    const face = this.face
    const white = (alpha: number) => `rgba(255,255,255,${alpha})`
    const pad = w * 0.067
    const col = w * 0.53
    const left = col - pad - h * 0.02
    const right = w - pad - col - h * 0.02
    ctx.textBaseline = 'alphabetic'

    const shade = ctx.createLinearGradient(0, h * 0.22, 0, h * 0.62)
    shade.addColorStop(0, 'rgba(8, 8, 10, 0)')
    shade.addColorStop(0.55, 'rgba(8, 8, 10, 0.7)')
    shade.addColorStop(1, 'rgba(8, 8, 10, 0.96)')
    ctx.fillStyle = shade
    ctx.fillRect(0, h * 0.22, w, h * 0.78)

    const gap = h * 0.0013
    const title = (text: string, x: number, y: number, max: number) => {
      ctx.textAlign = 'left'
      ctx.fillStyle = white(0.5)
      style(ctx, h * 0.0135, 400, face.stack)
      spread(ctx, clip(ctx, text, max), x, y, gap)
      ctx.textAlign = 'left'
    }

    const list = (items: string[], x: number, y0: number, name: string, wide: number) => {
      title(name, x, y0, wide)
      const band = items.length ? items : ['—']
      band.forEach((item, index) => {
        const y = y0 + h * 0.034 + index * h * 0.026
        ctx.fillStyle = white(0.45)
        place(ctx, String(index + 1), x, y, h * 0.0175, 500, face.stack, h * 0.024)
        ctx.fillStyle = white(0.94)
        place(ctx, item, x + h * 0.026, y, h * 0.0175, 500, face.stack, wide - h * 0.026)
      })
    }

    const rows1 = rows(total.artists)
    const rows2 = rows(total.songs)
    if (total.services.length) {
      title('PLATFORMS', pad, h * 0.505, left)
      const icon = h * 0.022
      let at = pad
      for (const item of total.services) {
        mark(ctx, item.icon, at, h * 0.52, icon, white(0.62))
        at += icon * 1.45
      }
    }

    list(rows1, pad, h * 0.585, rows1.length === 1 ? 'TOP ARTIST' : 'TOP ARTISTS', left)
    list(rows2, col, h * 0.585, rows2.length === 1 ? 'TOP SONG' : 'TOP SONGS', right)

    const stat = h * 0.032
    title('MINUTES LISTENED', pad, h * 0.762, left)
    const minutes = total.minutes > 0 ? digits(total.minutes) : ''
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fff'
    place(ctx, minutes, pad, h * 0.812, stat, 500, face.stack, left)

    title('TOP GENRE', col, h * 0.762, right)
    const genre = total.genre
    ctx.fillStyle = '#fff'
    place(ctx, genre, col, h * 0.812, stat, 500, face.stack, right)


    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w - pad + h * 0.01, h)
    ctx.clip()
    ctx.fillStyle = white(0.78)
    stretch(ctx, 'VINYL.ARYAN.AM/WRAPPED', w - pad, h * 0.955, h * 0.026, 500, face.stack)
    ctx.restore()

    this.papermap.needsUpdate = true
  }

  private resize = () => {
    if (this.busy) return
    const width = this.holder.clientWidth
    const height = this.holder.clientHeight
    if (!width || !height) return
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(width, height, false)
    this.aspect = width / height
    this.shape()
    if (this.labelsize !== 1600) {
      this.labelsize = 1600
      this.write()
    }
  }

  private down = (event: PointerEvent) => {
    if (this.busy) return
    this.drag = { x: event.clientX, y: event.clientY }
    this.canvas.setPointerCapture(event.pointerId)
  }

  private move = (event: PointerEvent) => {
    if (!this.drag || this.busy) return
    this.goal.yaw = clamp(this.goal.yaw + (event.clientX - this.drag.x) * 0.006, -1.4, 1.4)
    this.goal.pitch = clamp(this.goal.pitch + (event.clientY - this.drag.y) * 0.006, -1.5, 1.2)
    this.drag = { x: event.clientX, y: event.clientY }
  }

  private up = () => { this.drag = null }

  private reset = () => {
    if (!this.busy) this.goal = target(this.base)
  }

  private wheel = (event: WheelEvent) => {
    event.preventDefault()
    if (this.busy) return
    this.goal.zoom = clamp(this.goal.zoom * Math.exp(-event.deltaY * 0.0012), 0.6, 3.5)
  }

  private tick = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.time = Math.min(this.time + dt, this.cap)
    if (this.spun) this.turn += dt
    const ease = 1 - Math.exp(-dt * 6)
    for (const key of KEYS) this.now[key] += (this.goal[key] - this.now[key]) * ease
    this.disc.rotation.z = -this.turn * (Math.PI / 2)
    this.field.uniforms.u_time.value = (this.time * Math.PI * 2) / PERIOD
    this.apply()
    this.draw()
  }
}

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
