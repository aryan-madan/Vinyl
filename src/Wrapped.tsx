import { useEffect, useMemo, useRef, useState } from 'react'
import { Head } from './components/Head'
import { WrapSide } from './components/WrapSide'
import { Wrap } from './components/Wrap'
import { Foot } from './components/Foot'
import { image, save, video } from './lib/export'
import { search, type Tune } from './lib/data'
import { tally } from './lib/stats'
import type { Field, Part } from './lib/stats'
import { useTrack } from './lib/track'
import { ratios } from './lib/views'
import type { Card } from './lib/card'

export function Wrapped() {
  const [word, setword] = useState('')
  const [hits, sethits] = useState<Tune[]>([])
  const [tune, settune] = useState<Tune | null>(null)
  const [parts, setparts] = useState<Part[]>([])
  const [active, setactive] = useState('')
  const [frame, setframe] = useState(0)
  const [spin, setspin] = useState(true)
  const [type, settype] = useState('system')
  const [view, setview] = useState('showcase')
  const [loop, setloop] = useState(1)
  const [busy, setbusy] = useState('')
  const [progress, setprogress] = useState(0)
  const [note, setnote] = useState('')
  const [status, setstatus] = useState('')
  const [expanded, setexpanded] = useState(false)
  const card = useRef<Card | null>(null)
  const { audio, playing, time, duration, load, toggle, reset, events } = useTrack()
  const size = ratios[frame]
  const total = useMemo(() => tally(parts), [parts])

  useEffect(() => { document.title = 'Vinyl Wrapped - Combine Your Listening' }, [])

  async function find(term: string) {
    setword(term)
    setexpanded(Boolean(term.trim()))
    setstatus('')
    if (!term.trim()) {
      sethits([])
      setbusy('')
      return
    }
    sethits([])
    setbusy('search')
    try {
      const rows = await search(term)
      sethits(rows)
      if (!rows.length) setstatus('NO SONGS FOUND')
    } catch {
      setstatus('SEARCH FAILED — TRY AGAIN')
    } finally {
      setbusy('')
    }
  }

  function pick(item: Tune) {
    settune(item)
    sethits([])
    setword(item.song.toUpperCase())
    setstatus('')
    load(item)
  }

  function add(key: string) {
    setparts((list) => [...list, { key, minutes: '', genre: '', songs: '', artists: '' }])
    setactive(key)
  }

  function drop(key: string) {
    setparts((list) => list.filter((part) => part.key !== key))
    if (active === key) setactive('')
  }

  function edit(key: string, field: Field, value: string) {
    setparts((list) => list.map((part) => part.key === key ? { ...part, [field]: value } : part))
  }

  async function run(kind: 'image' | 'video') {
    const target = card.current
    if (!target) return
    setbusy(kind)
    setprogress(0)
    setnote('')
    try {
      const blob = kind === 'image'
        ? await image(target, size.width, size.height)
        : await video(target, size.width, size.height, loop, setprogress)
      const ext = kind === 'image' ? 'png' : blob.type.includes('mp4') ? 'mp4' : 'webm'
      save(blob, `WRAPPED ${new Date().getFullYear()}.${ext}`)
    } catch {
      setnote(kind === 'video' ? 'VIDEO EXPORT FAILED' : 'IMAGE EXPORT FAILED')
    } finally {
      setbusy('')
      setprogress(0)
    }
  }

  return (
    <main className="page">
      <Head word={word} setword={setword} find={find} expanded={expanded} hits={hits} finding={busy === 'search'} status={status} pick={pick} />
      <WrapSide parts={parts} active={active} setactive={setactive} edit={edit} add={add} drop={drop} tune={tune} spin={spin} setspin={setspin} type={type} settype={settype} view={view} setview={setview} frame={frame} setframe={setframe} loop={loop} setloop={setloop} busy={busy} progress={progress} note={note} run={run} />
      <section className="space" aria-label="Wrapped card preview">
        <Wrap key={size.key} stage={card} tune={tune} total={total} type={type} view={view} frame={size} spin={spin} />
      </section>
      <audio ref={audio} {...events} />
      <Foot tune={tune} playing={playing} time={time} duration={duration} toggle={toggle} reset={reset} />
    </main>
  )
}
