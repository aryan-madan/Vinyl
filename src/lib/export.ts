const TYPES = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm']

export type Shot = {
  canvas: HTMLCanvasElement
  cap: number
  size: (width: number, height: number) => void
  draw: () => void
  restore: () => void
  rewind: () => void
  span: (loops: number) => number
  turned: () => number
}

export async function image(shot: Shot, width: number, height: number): Promise<Blob> {
  shot.size(width, height)
  shot.draw()
  try {
    return await new Promise((done, fail) => {
      shot.canvas.toBlob((blob) => blob ? done(blob) : fail(new Error('empty')), 'image/png')
    })
  } finally {
    shot.restore()
  }
}

export async function video(shot: Shot, width: number, height: number, loops: number, progress: (value: number) => void) {
  if (typeof MediaRecorder === 'undefined') throw new Error('unsupported')
  const type = TYPES.find((item) => MediaRecorder.isTypeSupported(item))
  if (!type) throw new Error('unsupported')
  shot.size(width, height)
  shot.rewind()
  const limit = shot.span(loops)
  shot.cap = limit
  const bits: Blob[] = []
  let rec: MediaRecorder
  try {
    rec = new MediaRecorder(shot.canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 24_000_000 })
  } catch (err) {
    shot.restore()
    throw err
  }
  rec.ondataavailable = (event) => { if (event.data.size) bits.push(event.data) }
  return new Promise<Blob>((done, fail) => {
    let frame = 0
    rec.onerror = () => { cancelAnimationFrame(frame); shot.restore(); fail(new Error('recording failed')) }
    rec.onstop = () => {
      cancelAnimationFrame(frame)
      shot.restore()
      done(new Blob(bits, { type }))
    }
    rec.start()
    const poll = () => {
      const value = Math.min(shot.turned() / limit, 1)
      progress(value)
      if (value >= 1) rec.stop()
      else frame = requestAnimationFrame(poll)
    }
    frame = requestAnimationFrame(poll)
  })
}

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
