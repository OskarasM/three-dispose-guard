import { ArrowIcon, InstallCommand } from '../chrome'
import { INSTALL_COMMAND } from '../site'
import { SharedDemo } from './SharedDemo'

export function Hero() {
  return (
    <div className="hero section-shell">
      <div className="hero-copy">
        <h1>Stop 3D websites filling up <em>graphics memory.</em></h1>
        <p className="hero-lede">
          3D pages can slowly fill graphics memory, and deleting the wrong model or image
          causes trouble because other objects may still be using it. Dispose Guard keeps
          track, and deletes each one when nobody needs it any more.
        </p>
      </div>
      <SharedDemo />
      <div className="hero-next">
        <p>A free library for Three.js and React Three Fiber.</p>
        <div className="hero-actions">
          <InstallCommand command={INSTALL_COMMAND} />
          <a className="button button-secondary" href="#difference">Why it helps <ArrowIcon /></a>
        </div>
      </div>
    </div>
  )
}
