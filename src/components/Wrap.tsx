import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import type { Tune } from '../lib/data'
import type { Total } from '../lib/stats'
import type { Card } from '../lib/card'

type Props = {
  stage: RefObject<Card | null>
  tune: Tune | null
  total: Total
  type: string
  view: string
  frame: { width: number; height: number }
  spin: boolean
}

export function Wrap({ stage, tune, total, type, view, frame, spin }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const [ready, setready] = useState(false)
  const [note, setnote] = useState('')

  useEffect(() => {
    if (!holder.current) return
    let live = true
    let room: Card | null = null
    import('../lib/card').then(({ Card: Model }) => {
      if (!live || !holder.current) return
      holder.current.replaceChildren()
      room = new Model(holder.current)
      stage.current = room
      setready(true)
    }).catch(() => {
      if (live) setnote('CARD PREVIEW UNAVAILABLE')
    })
    return () => {
      live = false
      if (room) {
        room.destroy()
        if (stage.current === room) stage.current = null
      }
    }
  }, [stage])

  useEffect(() => {
    if (!ready || !tune || !stage.current) return
    let live = true
    import('../lib/palette').then(({ load, dominant }) => load(tune.art).then((img) => {
      if (!live || !stage.current) return
      stage.current.paint(img, dominant(img))
      setnote('')
    })).catch(() => {
      if (live) setnote('ARTWORK COULD NOT LOAD')
    })
    return () => { live = false }
  }, [ready, stage, tune])

  useEffect(() => { if (ready) stage.current?.stats(total) }, [ready, stage, total])
  useEffect(() => { if (ready) stage.current?.frame(frame.width, frame.height) }, [ready, stage, frame])
  useEffect(() => { if (ready) stage.current?.typeface(type) }, [ready, stage, type])
  useEffect(() => { if (ready) stage.current?.view(view) }, [ready, stage, view])
  useEffect(() => { if (ready) stage.current?.play(spin) }, [ready, stage, spin])

  return (
    <div className="arena">
      <div className="frame" style={{ '--w': frame.width, '--h': frame.height, '--ratio': frame.width / frame.height } as CSSProperties}>
        <div className="canvas" ref={holder} />
        {note && <span className="viewerror">{note}</span>}
      </div>
    </div>
  )
}
