import { useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import type { Tune } from './data'

export function useTrack() {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setplaying] = useState(false)
  const [time, settime] = useState(0)
  const [duration, setduration] = useState(0)

  function load(tune: Tune | null) {
    const track = audio.current
    if (!track) return
    track.pause()
    track.currentTime = 0
    setplaying(false)
    settime(0)
    setduration(0)
    if (tune?.preview) {
      track.src = tune.preview
      track.load()
      void track.play().catch(() => setplaying(false))
    } else {
      track.removeAttribute('src')
      track.load()
    }
  }

  function toggle() {
    const track = audio.current
    if (!track?.src) return
    if (track.paused) void track.play().catch(() => setplaying(false))
    else track.pause()
  }

  function reset() {
    const track = audio.current
    if (!track) return
    track.pause()
    track.currentTime = 0
    setplaying(false)
    settime(0)
  }

  const events = {
    onPlay: () => setplaying(true),
    onPause: () => setplaying(false),
    onTimeUpdate: (event: SyntheticEvent<HTMLAudioElement>) => settime(event.currentTarget.currentTime),
    onLoadedMetadata: (event: SyntheticEvent<HTMLAudioElement>) => setduration(event.currentTarget.duration || 0),
    onEnded: () => setplaying(false),
  }

  return { audio, playing, time, duration, load, toggle, reset, events }
}
