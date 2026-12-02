import { useState } from 'react'
import { services } from '../lib/services'
import { faces } from '../lib/faces'
import { digits } from '../lib/stats'
import type { Field, Part } from '../lib/stats'
import type { Tune } from '../lib/data'
import { ratios, views } from '../lib/views'
import { Tabs } from './Tabs'

type Props = {
  parts: Part[]
  active: string
  setactive: (key: string) => void
  edit: (key: string, field: Field, value: string) => void
  add: (key: string) => void
  drop: (key: string) => void
  tune: Tune | null
  spin: boolean
  setspin: (on: boolean) => void
  type: string
  settype: (type: string) => void
  view: string
  setview: (view: string) => void
  frame: number
  setframe: (frame: number) => void
  loop: number
  setloop: (loop: number) => void
  busy: string
  progress: number
  note: string
  run: (kind: 'image' | 'video') => void
}

const loops = [1, 2, 3]
const mobileTabs = [
  { key: 'services', label: 'SERVICES' },
  { key: 'song', label: 'SONG' },
  { key: 'view', label: 'VIEW' },
  { key: 'text', label: 'TEXT' },
  { key: 'frame', label: 'FRAME' },
  { key: 'loop', label: 'LOOP' },
  { key: 'export', label: 'EXPORT' },
]

function Icon({ path }: { path: string }) {
  return <svg className="svcicon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
}

export function WrapSide({ parts, active, setactive, edit, add, drop, tune, spin, setspin, type, settype, view, setview, frame, setframe, loop, setloop, busy, progress, note, run }: Props) {
  const [mobileTab, setmobileTab] = useState('services')
  const chosen = parts.find((part) => part.key === active)
  const spare = services.filter((item) => !parts.some((part) => part.key === item.key))
  const name = services.find((item) => item.key === chosen?.key)?.name ?? ''

  return (
    <aside className="side">
      <Tabs tabs={mobileTabs} active={mobileTab} setactive={setmobileTab} />
      <section className={`group mobile-panel ${mobileTab === 'services' ? 'mobile-active' : ''}`} data-panel="services" id="mobile-panel-services" role="tabpanel" aria-labelledby="mobile-tab-services">
        <h2>SERVICES</h2>
        {parts.map((part) => {
          const row = services.find((item) => item.key === part.key)
          if (!row) return null
          const count = Number(part.minutes.replace(/[^\d.]/g, ''))
          return (
            <div className={`listrow svcrow ${active === part.key ? 'active' : ''}`} key={part.key}>
              <button className="svcpick" type="button" onClick={() => setactive(part.key)}>
                <span className="svcname"><Icon path={row.icon} />{row.name.toUpperCase()}</span>
              </button>
              <span className="rowvalue">{count > 0 ? `${digits(count)} MIN` : ''}</span>
              <button className="svcdrop" type="button" aria-label={`Remove ${row.name}`} onClick={() => drop(part.key)}>−</button>
            </div>
          )
        })}
        {!parts.length && <p className="listrow helprow">NO SERVICES YET</p>}
        {spare.length > 0 && <div className="subgroup">
          <h2>ADD SERVICE</h2>
          {spare.map((item) => <button className="listrow" key={item.key} onClick={() => add(item.key)}><span className="svcname"><Icon path={item.icon} />{item.name.toUpperCase()}</span><span className="rowvalue">ADD</span></button>)}
        </div>}
        {chosen && <div className="subgroup">
          <h2>{name.toUpperCase()}</h2>
          <label className="field"><span>MINUTES</span><input value={chosen.minutes} inputMode="numeric" placeholder="0" onChange={(event) => edit(chosen.key, 'minutes', event.target.value)} /></label>
          <label className="field"><span>TOP GENRE</span><input value={chosen.genre} placeholder="—" onChange={(event) => edit(chosen.key, 'genre', event.target.value)} /></label>
          <label className="field"><span>TOP SONGS</span><input value={chosen.songs} placeholder="ONE, TWO" onChange={(event) => edit(chosen.key, 'songs', event.target.value)} /></label>
          <label className="field"><span>TOP ARTISTS</span><input value={chosen.artists} placeholder="ONE, TWO" onChange={(event) => edit(chosen.key, 'artists', event.target.value)} /></label>
          <button className="listrow" onClick={() => drop(chosen.key)}><span>REMOVE SERVICE</span></button>
        </div>}
      </section>
      <section className={`group mobile-panel ${mobileTab === 'song' ? 'mobile-active' : ''}`} data-panel="song" id="mobile-panel-song" role="tabpanel" aria-labelledby="mobile-tab-song">
        <h2>SONG</h2>
        <p className="listrow helprow">{tune ? `${tune.song} — ${tune.artist}`.toUpperCase() : 'SEARCH A SONG ABOVE'}</p>
        <button className={`listrow ${spin ? 'active' : ''}`} onClick={() => setspin(!spin)}><span>SPIN RECORD</span><span className="rowvalue">{spin ? 'ON' : 'OFF'}</span></button>
      </section>
      <section className={`group mobile-panel ${mobileTab === 'view' ? 'mobile-active' : ''}`} data-panel="view" id="mobile-panel-view" role="tabpanel" aria-labelledby="mobile-tab-view">
        <h2>VIEW</h2>
        {views.map((item) => <button className={`listrow ${view === item.key ? 'active' : ''}`} key={item.key} onClick={() => setview(item.key)}><span>{item.name.toUpperCase()}</span></button>)}
      </section>
      <section className={`group mobile-panel ${mobileTab === 'text' ? 'mobile-active' : ''}`} data-panel="text" id="mobile-panel-text" role="tabpanel" aria-labelledby="mobile-tab-text">
        <h2>TEXT</h2>
        <p className="sidelabel">TYPEFACE</p>
        {faces.map((item) => <button className={`listrow ${type === item.key ? 'active' : ''}`} key={item.key} onClick={() => settype(item.key)}><span>{item.name}</span></button>)}
      </section>
      <section className={`group mobile-panel ${mobileTab === 'frame' ? 'mobile-active' : ''}`} data-panel="frame" id="mobile-panel-frame" role="tabpanel" aria-labelledby="mobile-tab-frame">
        <h2>FRAME</h2>
        {ratios.map((item, idx) => <button className={`listrow ${frame === idx ? 'active' : ''}`} key={item.key} onClick={() => setframe(idx)}><span>{item.name.toUpperCase()}</span><span className="rowvalue">{item.label}</span></button>)}
      </section>
      <section className={`group mobile-panel ${mobileTab === 'loop' ? 'mobile-active' : ''}`} data-panel="loop" id="mobile-panel-loop" role="tabpanel" aria-labelledby="mobile-tab-loop">
        <h2>VIDEO LOOP</h2>
        {loops.map((item) => <button className={`listrow ${loop === item ? 'active' : ''}`} key={item} onClick={() => setloop(item)}><span>{item * 4} SECOND LOOP</span><span className="rowvalue">{item * 4}S</span></button>)}
      </section>
      <section className={`group mobile-panel ${mobileTab === 'export' ? 'mobile-active' : ''}`} data-panel="export" id="mobile-panel-export" role="tabpanel" aria-labelledby="mobile-tab-export">
        <h2>EXPORT</h2>
        <button className="listrow exportrow" disabled={!!busy} onClick={() => run('image')}><span>{busy === 'image' ? 'SAVING PNG…' : 'SAVE PNG'}</span></button>
        <button className="listrow exportrow" disabled={!!busy} onClick={() => run('video')}>
          <i style={{ transform: `scaleX(${busy === 'video' ? progress : 0})` }} />
          <span>{busy === 'video' ? `RECORDING ${Math.round(progress * 100)}%` : 'SAVE VIDEO'}</span>
        </button>
        {note && <p className="exporterror">{note}</p>}
        <p className="listrow helprow">VINYL.ARYAN.AM/WRAPPED</p>
      </section>
    </aside>
  )
}
