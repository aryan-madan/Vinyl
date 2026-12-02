import { useRef } from 'react'
import type { KeyboardEvent } from 'react'

type Tab = { key: string; label: string }

type Props = { tabs: Tab[]; active: string; setactive: (key: string) => void }

export function Tabs({ tabs, active, setactive }: Props) {
  const list = useRef<HTMLElement>(null)

  function keydown(event: KeyboardEvent<HTMLElement>) {
    const bar = list.current
    if (!bar) return
    const index = tabs.findIndex((tab) => tab.key === active)
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else return
    event.preventDefault()
    setactive(tabs[next].key)
    bar.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <nav className="mobile-tabs" ref={list} role="tablist" aria-label="Settings" onKeyDown={keydown}>
      {tabs.map((tab) => <button className={`mobile-tab ${active === tab.key ? 'active' : ''}`} id={`mobile-tab-${tab.key}`} key={tab.key} type="button" role="tab" tabIndex={active === tab.key ? 0 : -1} aria-selected={active === tab.key} aria-controls={`mobile-panel-${tab.key}`} onClick={() => setactive(tab.key)}>{tab.label}</button>)}
    </nav>
  )
}
