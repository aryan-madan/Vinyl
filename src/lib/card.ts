import { CanvasTexture, CircleGeometry, Clock, Color, DataTexture, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three'
import { digits } from './stats'
import type { Total } from './stats'

const PERIOD = 4
const YEAR = new Date().getFullYear()
const MONO = "'Azeret Mono', monospace"
const DISPLAY = "'Clash Display', sans-serif"
const GAPS = [0.5, 0.61, 0.7, 0.79, 0.88]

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
  float v = sin(p.x * 2.4 + t) * 0.28;
  v += sin(p.y * 2.1 - t) * 0.26;
  v += sin((p.x * 1.1 + p.y * 1.9) - t * 2.0) * 0.2;
  v += sin(length(p * 1.7) - t * 3.0) * 0.18;
  return clamp(v + 0.54, 0.0, 1.0);
}

void main() {
  float asp = u_size.x / u_size.y;
  vec2 p = vec2((v_uv.x - 0.5) * asp, v_uv.y - 0.5);
  vec2 grid = u_size / max(4.0, u_size.y / 220.0) + vec2(sin(u_time) * 1.6, cos(u_time) * 1.6);
  vec2 cell = v_uv * grid;
  vec2 id = floor(cell);
  vec2 spot = (id + 0.5) / grid;
  vec2 q = vec2((spot.x - 0.5) * asp, spot.y - 0.5);
  float v = field(q, u_time);
  float b = texture2D(u_bayer, (mod(id, 4.0) + 0.5) / 4.0).r;
  vec2 gap = fract(cell) - 0.5;
  float dot = step(max(abs(gap.x), abs(gap.y)), 0.16 + 0.3 * v);
  float lit = step(b, v) * dot;
  float amp = 0.22 + 0.78 * smoothstep(0.08, 0.72, v);
  float halo = smoothstep(u_disc.z, u_disc.z * 0.15, length(q - u_disc.xy));
  float vig = smoothstep(1.05, 0.12, length(p * vec2(0.82, 0.72)));
  vec3 base = vec3(0.032, 0.032, 0.038);
  vec3 col = mix(base, u_tint, lit * amp * (0.35 + 0.65 * vig));
  col += u_tint * halo * 0.06;
  col *= mix(0.4, 1.0, vig);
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

export function marks(w: number, h: number) {
  const pad = w * 0.075
  const radius = Math.min(w * 0.33, h * 0.175)
  return { pad, radius, mid: h * 0.355, label: radius * 0.34 }
}

function width(ctx: CanvasRenderingContext2D, text: string, gap: number) {
  let total = 0
  for (const char of text) total += ctx.measureText(char).width + gap
  return Math.max(0, total - gap)
}

function spread(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number, align = 'left') {
  let at = align === 'right' ? x - width(ctx, text, gap) : x
  for (const char of text) {
    ctx.fillText(char, at, y)
    at += ctx.measureText(char).width + gap
  }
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
  return list.length > 3 ? [...list.slice(0, 2), `+${list.length - 2} MORE`] : list
}

function tier(color: number, level: number) {
  const r = (color >> 16) & 255
  const g = (color >> 8) & 255
  const b = color & 255
  const top = Math.max(r, g, b, 1)
  return new Color().setRGB((r * level) / top, (g * level) / top, (b * level) / top)
}

function css(color: number) {
  const r = (color >> 16) & 255
  const g = (color >> 8) & 255
  const b = color & 255
  const top = Math.max(r, g, b, 1)
  const k = 235 / top
  return `${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)}`
}

function paper(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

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
  private camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 20)
  private field: ShaderMaterial
  private disc: HTMLCanvasElement
  private discmap: CanvasTexture
  private discmesh: Mesh
  private print: HTMLCanvasElement
  private printmap: CanvasTexture
  private labelmesh: Mesh
  private type: HTMLCanvasElement
  private typemap: CanvasTexture
  private typemesh: Mesh
  private art: HTMLImageElement | null = null
  private hue = 0x5c5f70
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

  constructor(holder: HTMLElement) {
    this.holder = holder
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    this.renderer.setClearColor(0x08080a, 1)
    this.canvas = this.renderer.domElement
    holder.appendChild(this.canvas)

    this.field = new ShaderMaterial({
      uniforms: {
        u_bayer: { value: bayer() },
        u_tint: { value: new Color() },
        u_disc: { value: new Vector3(0, 0.145, 0.175) },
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

    this.disc = paper(900, 1600)
    this.discmap = new CanvasTexture(this.disc)
    this.discmap.colorSpace = SRGBColorSpace
    this.discmesh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.discmap, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    this.discmesh.renderOrder = 1

    this.print = paper(512, 512)
    this.printmap = new CanvasTexture(this.print)
    this.printmap.colorSpace = SRGBColorSpace
    this.labelmesh = new Mesh(new CircleGeometry(1, 128), new MeshBasicMaterial({ map: this.printmap, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    this.labelmesh.renderOrder = 2

    this.type = paper(900, 1600)
    this.typemap = new CanvasTexture(this.type)
    this.typemap.colorSpace = SRGBColorSpace
    this.typemesh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.typemap, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    this.typemesh.renderOrder = 3

    this.camera.position.z = 5
    this.scene.add(sky, this.discmesh, this.labelmesh, this.typemesh)

    this.watcher = new ResizeObserver(this.resize)
    this.watcher.observe(holder)
    this.resize()
    this.shape()
    this.field.uniforms.u_tint.value.copy(tier(this.hue, 0.7))
    this.record()
    this.write()
    Promise.all([document.fonts.load(`700 64px ${DISPLAY}`), document.fonts.load(`400 64px ${MONO}`)])
      .then(() => this.write())
      .catch(() => {})
    this.renderer.setAnimationLoop(this.tick)
  }

  paint(img: HTMLImageElement, color: number) {
    this.art = img
    this.hue = color
    this.field.uniforms.u_tint.value.copy(tier(color, 0.7))
    this.label()
    this.record()
  }

  stats(total: Total) {
    this.total = total
    this.write()
  }

  play(on: boolean) {
    this.spun = on
  }

  frame(width: number, height: number) {
    this.aspect = width / height
    this.shape()
    this.label()
    this.record()
    this.write()
  }

  size(width: number, height: number) {
    this.busy = true
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.aspect = width / height
    this.shape()
    this.labelsize = Math.min(height, 2160)
    this.label()
    this.record()
    this.write()
  }

  restore() {
    this.busy = false
    this.cap = Infinity
    this.labelsize = 1600
    this.resize()
    this.label()
    this.record()
    this.write()
  }

  rewind() {
    this.time = 0
    this.turn = 0
    this.clock.getDelta()
  }

  span(loops: number) {
    return loops * PERIOD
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
    this.discmap.dispose()
    this.printmap.dispose()
    this.typemap.dispose()
    this.field.dispose()
    this.canvas.remove()
  }

  private shape() {
    const a = this.aspect
    this.camera.left = -a / 2
    this.camera.right = a / 2
    this.camera.top = 0.5
    this.camera.bottom = -0.5
    this.camera.updateProjectionMatrix()
    this.discmesh.scale.set(a, 1, 1)
    this.typemesh.scale.set(a, 1, 1)
    const { mid, radius, label } = marks(a, 1)
    this.labelmesh.position.set(0, 0.5 - mid, 0)
    this.labelmesh.scale.setScalar(label)
    const disc = this.field.uniforms.u_disc.value as Vector3
    disc.set(0, 0.5 - mid, radius)
    const size = this.field.uniforms.u_size.value as Vector2
    size.set(this.canvas.width || 1080, this.canvas.height || 1920)
  }

  private label() {
    const side = Math.min(this.labelsize, 720)
    resize(this.print, this.printmap, side, side)
    const ctx = this.print.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, side, side)
    ctx.save()
    ctx.beginPath()
    ctx.arc(side / 2, side / 2, side / 2, 0, Math.PI * 2)
    ctx.clip()
    if (this.art) {
      const img = this.art
      const scale = Math.max(side / img.naturalWidth, side / img.naturalHeight)
      const w = img.naturalWidth * scale
      const h = img.naturalHeight * scale
      ctx.drawImage(img, (side - w) / 2, (side - h) / 2, w, h)
    } else {
      ctx.fillStyle = '#1a1a1d'
      ctx.fillRect(0, 0, side, side)
    }
    const shade = ctx.createRadialGradient(side / 2, side / 2, side * 0.34, side / 2, side / 2, side * 0.5)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,0.38)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, side, side)
    ctx.restore()
    ctx.fillStyle = '#070708'
    ctx.beginPath()
    ctx.arc(side / 2, side / 2, side * 0.018, 0, Math.PI * 2)
    ctx.fill()
    this.printmap.needsUpdate = true
  }

  private record() {
    const h = this.labelsize
    const w = Math.max(512, Math.round(h * this.aspect))
    resize(this.disc, this.discmap, w, h)
    const ctx = this.disc.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    const { mid, radius, label } = marks(w, h)
    const cx = w / 2
    const cy = mid
    const rgb = css(this.hue)

    const body = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.1, cx, cy, radius)
    body.addColorStop(0, '#34343c')
    body.addColorStop(0.55, '#1e1e24')
    body.addColorStop(1, '#121216')
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.clip()
    const sheen = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius)
    sheen.addColorStop(0, `rgba(${rgb}, 0.22)`)
    sheen.addColorStop(0.45, `rgba(${rgb}, 0.05)`)
    sheen.addColorStop(1, `rgba(${rgb}, 0.1)`)
    ctx.fillStyle = sheen
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

    const from = radius * 0.36
    const step = Math.max(1, radius * 0.0042)
    let ring = 0
    for (let r = from; r < radius * 0.985; r += step) {
      ring += 1
      const alpha = 0.05 + ((ring * 37) % 11) * 0.009
      ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`
      ctx.lineWidth = Math.max(0.6, radius * 0.0016)
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const gap of GAPS) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'
      ctx.lineWidth = Math.max(1, radius * 0.004)
      ctx.beginPath()
      ctx.arc(cx, cy, radius * gap, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()

    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = Math.max(1.5, radius * 0.004)
    ctx.beginPath()
    ctx.arc(cx, cy, radius - ctx.lineWidth / 2, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = '#0a0a0c'
    ctx.beginPath()
    ctx.arc(cx, cy, label, 0, Math.PI * 2)
    ctx.fill()
    this.discmap.needsUpdate = true
  }

  private write() {
    const h = this.labelsize
    const w = Math.max(512, Math.round(h * this.aspect))
    resize(this.type, this.typemap, w, h)
    const ctx = this.type.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    const { pad } = marks(w, h)
    const total = this.total
    const white = (alpha: number) => `rgba(255,255,255,${alpha})`
    const room = w - pad * 2
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    ctx.fillStyle = '#fff'
    ctx.font = `700 ${h * 0.031}px ${DISPLAY}`
    ctx.fillText('WRAPPED', pad, h * 0.084)

    const names = total.services.map((item) => item.name.toUpperCase()).join(' + ')
    ctx.fillStyle = white(0.5)
    ctx.font = `400 ${h * 0.0105}px ${MONO}`
    ctx.fillText(names ? `${YEAR} · ${names}` : `${YEAR} · NO SERVICES YET`, pad, h * 0.106)

    const size = h * 0.026
    let at = w - pad
    for (let i = total.services.length - 1; i >= 0; i -= 1) {
      at -= size
      mark(ctx, total.services[i].icon, at, h * 0.0705 - size / 2, size, white(0.62))
      at -= size * 0.55
    }

    ctx.fillStyle = white(0.5)
    ctx.font = `400 ${h * 0.0095}px ${MONO}`
    spread(ctx, 'MINUTES LISTENED', pad, h * 0.612, h * 0.0022)

    const value = total.minutes > 0 ? digits(total.minutes) : '—'
    let scale = h * 0.062
    ctx.font = `700 ${scale}px ${MONO}`
    while (scale > h * 0.024 && ctx.measureText(value).width > room) {
      scale -= h * 0.002
      ctx.font = `700 ${scale}px ${MONO}`
    }
    ctx.fillStyle = '#fff'
    ctx.fillText(value, pad, h * 0.688)

    ctx.fillStyle = white(0.16)
    ctx.fillRect(pad, h * 0.706, room, Math.max(1, h * 0.0008))

    ctx.fillStyle = white(0.5)
    ctx.font = `400 ${h * 0.0095}px ${MONO}`
    spread(ctx, 'TOP GENRE', pad, h * 0.742, h * 0.0022)
    ctx.fillStyle = '#fff'
    ctx.font = `400 ${h * 0.02}px ${MONO}`
    ctx.fillText(total.genre ? clip(ctx, total.genre.toUpperCase(), room) : '—', pad, h * 0.784)

    const songs = rows(total.songs)
    const artists = rows(total.artists)
    ctx.fillStyle = white(0.5)
    ctx.font = `400 ${h * 0.0095}px ${MONO}`
    spread(ctx, songs.length === 1 ? 'TOP SONG' : 'TOP SONGS', pad, h * 0.838, h * 0.0022)
    spread(ctx, artists.length === 1 ? 'TOP ARTIST' : 'TOP ARTISTS', w - pad, h * 0.838, h * 0.0022, 'right')

    ctx.font = `400 ${h * 0.0145}px ${MONO}`
    ctx.fillStyle = white(0.9)
    const half = room / 2 - h * 0.02
    songs.forEach((item, index) => ctx.fillText(clip(ctx, item.toUpperCase(), half), pad, h * (0.876 + index * 0.028)))
    artists.forEach((item, index) => {
      const text = clip(ctx, item.toUpperCase(), half)
      ctx.fillText(text, w - pad - ctx.measureText(text).width, h * (0.876 + index * 0.028))
    })
    if (!songs.length) ctx.fillText('—', pad, h * 0.876)
    if (!artists.length) ctx.fillText('—', w - pad - ctx.measureText('—').width, h * 0.876)

    ctx.fillStyle = white(0.16)
    ctx.fillRect(pad, h * 0.948, room, Math.max(1, h * 0.0008))

    ctx.fillStyle = '#fff'
    ctx.font = `700 ${h * 0.022}px ${DISPLAY}`
    ctx.fillText('VINYL', pad, h * 0.978)
    ctx.fillStyle = white(0.6)
    ctx.font = `400 ${h * 0.0105}px ${MONO}`
    const url = 'VINYL.ARYAN.AM/WRAPPED'
    ctx.fillText(url, w - pad - ctx.measureText(url).width, h * 0.976)

    this.typemap.needsUpdate = true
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
      this.label()
      this.record()
      this.write()
    }
  }

  private tick = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.time = Math.min(this.time + dt, this.cap)
    if (this.spun) this.turn += dt
    this.labelmesh.rotation.z = -this.turn * Math.PI * 0.5
    this.field.uniforms.u_time.value = (this.time * Math.PI * 2) / PERIOD
    this.draw()
  }
}
