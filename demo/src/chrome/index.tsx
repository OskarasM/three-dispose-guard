/* The portable half of the site.
 *
 * The same file, byte for byte, in all three sites: the header and its phone
 * menu, the author block, the footer, the install command with its copy states,
 * the code card, and the tab picker with its fieldset and aria-pressed
 * semantics. It carries no colour and nothing about one project, so it reads
 * from the shared tokens and takes everything else as props.
 *
 * One file rather than seven, because the unit of reuse is "copy this into the
 * next repo", and one file is what that copies.
 */

import { useEffect, useRef, useState } from 'react'

export function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18">
      <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

export function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18">
      <path d="M10 3v9m0 0 4-4m-4 4L6 8M4 15h12" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function CopyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16">
      <rect x="6" y="6" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4 12H3V3h9v1" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

interface BrandProps {
  /** Split so the second half can take the accent colour. */
  name: readonly [string, string]
  href?: string
  label?: string
}

export function Brand({ name, href = '#top', label }: BrandProps) {
  return (
    <a className="brand" href={href} {...(label ? { 'aria-label': label } : {})}>
      <span className="brand-mark" aria-hidden="true" />
      <span>{name[0]}<span className="brand-accent">{name[1]}</span></span>
    </a>
  )
}

/** Under 900px the section links sit behind a Menu button. It closes on Escape,
 *  on a choice, and as soon as a press or the keyboard focus lands elsewhere. */
export function SiteHeader({
  name,
  nav,
  sourceUrl,
}: {
  name: readonly [string, string]
  nav: readonly { href: string; label: string }[]
  sourceUrl: string
}) {
  const [open, setOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const leave = (event: Event) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', leave, true)
    document.addEventListener('focusin', leave)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', leave, true)
      document.removeEventListener('focusin', leave)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header className="site-header" ref={header}>
      <Brand name={name} label={`${name[0]}${name[1]} home`} />
      <button
        ref={button}
        className="menu-button"
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpen(!open)}
      >
        Menu
      </button>
      <nav id="site-menu" className={open ? 'is-open' : undefined} aria-label="Primary navigation">
        {nav.map((item) => (
          <a key={item.href} href={item.href} onClick={() => setOpen(false)}>{item.label}</a>
        ))}
      </nav>
      <a className="header-link" href={sourceUrl}>
        Source <ArrowIcon />
      </a>
    </header>
  )
}

/** Who made this and where to reach them. The heading, the first sentence and
 *  the links are the same on all three sites; the second sentence is about this
 *  project. */
export function AuthorBlock({
  author,
  project,
  sourceUrl,
  npmUrl,
}: {
  author: { name: string; github: string; linkedin: string }
  project: string
  sourceUrl: string
  npmUrl?: string
}) {
  return (
    <section className="author" id="author" aria-labelledby="author-title">
      <div className="author-shell">
        <div>
          <h2 id="author-title">Built by {author.name}</h2>
          <p>I build interactive 3D websites with React, TypeScript and Three.js. {project}</p>
        </div>
        <ul className="author-links">
          <li><a className="button" href={author.linkedin}>LinkedIn</a></li>
          <li><a className="button" href={author.github}>GitHub</a></li>
          <li><a className="button" href={sourceUrl}>Source code</a></li>
          {npmUrl ? <li><a className="button" href={npmUrl}>npm package</a></li> : null}
        </ul>
      </div>
    </section>
  )
}

export function SiteFooter({
  name,
  blurb,
  related,
}: {
  name: readonly [string, string]
  blurb: string
  related: readonly { href: string; label: string; about: string }[]
}) {
  return (
    <footer className="site-footer">
      <div className="footer-row">
        <Brand name={name} />
        <p>{blurb}</p>
        <a className="footer-top" href="#top">Back to top</a>
      </div>
      <nav className="footer-links" aria-label="Related projects">
        <ul>
          {related.map((site) => (
            <li key={site.href}>
              <a href={site.href}>{site.label}</a>
              <p>{site.about}</p>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  )
}

/** Copy states are part of the component: a button that silently does nothing
 *  when the clipboard is unavailable is worse than one that says so. */
export function InstallCommand({ command, id = 'install-command' }: { command: string; id?: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(command)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="install-command">
      {/* Focusable because it scrolls horizontally on a narrow screen, and a
          scrollable region a keyboard cannot reach is a WCAG 2.1.1 failure. */}
      <code id={id} tabIndex={0}>{command}</code>
      <button className="copy-button" type="button" aria-describedby={id} onClick={copy}>
        <CopyIcon /> {status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : 'Copy'}
      </button>
    </div>
  )
}

export function CodeCard({
  filename,
  status,
  children,
}: {
  filename: string
  status?: string
  children: string
}) {
  return (
    <article className="quickstart-code">
      <div className="code-header">
        <span>{filename}</span>
        {status ? <span className="code-status">{status}</span> : null}
      </div>
      <pre tabIndex={0} role="region" aria-label={`${filename}, scrollable`}><code>{children}</code></pre>
    </article>
  )
}

/** A tab strip that is a real fieldset with a real legend, so a screen reader
 *  announces what the group is for before announcing which tab is pressed. */
export function TabPicker<Id extends string>({
  legend,
  tabs,
  selected,
  onSelect,
  disabled = false,
  className = 'scenario-picker',
  tabClassName = 'scenario-tab',
}: {
  legend: string
  tabs: readonly { id: Id; index?: string; title: string }[]
  selected: Id
  onSelect: (id: Id) => void
  disabled?: boolean
  className?: string
  tabClassName?: string
}) {
  return (
    <fieldset className={className} disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={tabClassName}
          type="button"
          aria-pressed={selected === tab.id}
          onClick={() => onSelect(tab.id)}
        >
          {tab.index ? <span>{tab.index}</span> : null}
          {tab.title}
        </button>
      ))}
    </fieldset>
  )
}
