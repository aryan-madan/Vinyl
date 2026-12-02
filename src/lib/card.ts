import { CanvasTexture, Clock, Color, DataTexture, DirectionalLight, Mesh, MeshBasicMaterial, NearestFilter, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RGBAFormat, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three'
import { Disc } from './record'
import { studio } from './stage'
import { image } from './palette'
import { digits } from './stats'
import type { Total } from './stats'
import { pick } from './faces'
import type { Face } from './faces'

const PERIOD = 12
const MONO = "'Azeret Mono', monospace"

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

function spread(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number) {
  let at = x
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
  return list.length > 5 ? [...list.slice(0, 4), `+${list.length - 4} MORE`] : list
}

function marks(w: number, h: number) {
  const side = Math.min(w * 0.78, h * 0.38)
  const top = h * 0.09
  return { side, top, mid: top + side / 2, radius: side * 0.46 }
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
  private camera = new PerspectiveCamera(30, 1, 0.1, 60)
  private field: ShaderMaterial
  private disc = new Disc()
  private text: Mesh
  private paper: HTMLCanvasElement
  private papermap: CanvasTexture
  private hue = 0x5c5f70
  private face: Face = pick('system')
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

    this.disc.rotation.set(0.13, -0.24, 0)
    this.disc.renderOrder = 1
    this.camera.position.z = 10
    this.camera.add(this.text)
    this.scene.add(sky, this.disc, this.camera, key, fill)

    this.watcher = new ResizeObserver(this.resize)
    this.watcher.observe(holder)
    this.resize()
    this.shape()
    this.write()
    Promise.all([document.fonts.load(`500 64px 'Strichpunkt Sans'`), document.fonts.load(`400 64px ${MONO}`)])
      .then(() => this.write())
      .catch(() => {})
    this.renderer.setAnimationLoop(this.tick)
  }

  paint(img: HTMLImageElement, color: number) {
    this.hue = color
    const art = image(img)
    this.disc.paint(art, color)
    this.disc.finish('color')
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
    document.fonts.load(`500 64px 'Strichpunkt Sans'`).then(() => this.write()).catch(() => {})
  }

  play(on: boolean) {
    this.spun = on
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
    this.papermap.dispose()
    this.art?.dispose()
    this.field.dispose()
    this.disc.dispose()
    this.scene.environment?.dispose()
    this.canvas.remove()
  }

  private shape() {
    const a = this.aspect
    const tan = Math.tan((this.camera.fov * Math.PI) / 360)
    const { mid, radius } = marks(a, 1)
    const high = 1 / radius
    this.camera.aspect = a
    this.camera.position.z = high / (2 * tan)
    this.camera.updateProjectionMatrix()
    this.disc.position.set(0, (0.5 - mid) * high, 0)
    const view = 2 * tan
    this.text.position.set(0, 0, -1)
    this.text.scale.set(view * a, view, 1)
    const size = this.field.uniforms.u_size.value as Vector2
    size.set(this.canvas.width || 1080, this.canvas.height || 1920)
    const disc = this.field.uniforms.u_disc.value as Vector3
    disc.set(0, 0.5 - mid, radius)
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
    const gap = w * 0.53
    const room = w * 0.53 - pad - h * 0.02
    const { side, top } = marks(w, h)
    const bottom = top + side
    ctx.textBaseline = 'alphabetic'

    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    ctx.font = `700 ${h * 0.028}px ${face.stack}`
    ctx.fillText('WRAPPED', w / 2, h * 0.062)

    const title = (text: string, x: number, y: number) => {
      ctx.textAlign = 'left'
      ctx.font = `400 ${h * 0.0105}px ${MONO}`
      ctx.fillStyle = white(0.55)
      spread(ctx, text, x, y, h * 0.0022)
      ctx.textAlign = 'left'
    }

    const list = (items: string[], x: number, y0: number, name: string) => {
      title(name, x, y0)
      const band = items.length ? items : ['—']
      band.forEach((item, index) => {
        const y = y0 + h * 0.033 + index * h * 0.028
        ctx.font = `700 ${h * 0.0165}px ${face.stack}`
        ctx.fillStyle = white(0.45)
        ctx.textAlign = 'left'
        ctx.fillText(String(index + 1), x, y)
        ctx.fillStyle = white(0.94)
        ctx.fillText(clip(ctx, item.toUpperCase(), room - h * 0.022), x + h * 0.024, y)
      })
    }

    const rows1 = rows(total.artists)
    const rows2 = rows(total.songs)
    list(rows1, pad, bottom + h * 0.075, rows1.length === 1 ? 'TOP ARTIST' : 'TOP ARTISTS')
    list(rows2, gap, bottom + h * 0.075, rows2.length === 1 ? 'TOP SONG' : 'TOP SONGS')

    const stat = h * 0.045
    title('MINUTES LISTENED', pad, h * 0.738)
    let size = stat
    const minutes = total.minutes > 0 ? digits(total.minutes) : '—'
    ctx.font = `700 ${size}px ${face.stack}`
    while (size > h * 0.022 && ctx.measureText(minutes).width > room) {
      size -= h * 0.002
      ctx.font = `700 ${size}px ${face.stack}`
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fff'
    ctx.fillText(minutes, pad, h * 0.792)

    title('TOP GENRE', gap, h * 0.738)
    let scale = stat
    const genre = total.genre ? total.genre.toUpperCase() : '—'
    ctx.font = `700 ${scale}px ${face.stack}`
    while (scale > h * 0.022 && ctx.measureText(genre).width > room) {
      scale -= h * 0.002
      ctx.font = `700 ${scale}px ${face.stack}`
    }
    ctx.fillStyle = '#fff'
    ctx.fillText(clip(ctx, genre, room), gap, h * 0.792)

    let at = pad
    for (const item of total.services) {
      mark(ctx, item.icon, at, h * 0.934, h * 0.023, white(0.7))
      at += h * 0.035
    }

    ctx.textAlign = 'right'
    ctx.font = `700 ${h * 0.019}px 'Clash Display', sans-serif`
    ctx.fillStyle = '#fff'
    ctx.fillText('VINYL.ARYAN.AM/WRAPPED', w - pad, h * 0.955)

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

  private tick = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.time = Math.min(this.time + dt, this.cap)
    if (this.spun) this.turn += dt
    this.disc.rotation.z = -this.turn * (Math.PI / 2)
    this.field.uniforms.u_time.value = (this.time * Math.PI * 2) / PERIOD
    this.draw()
  }
}
