// Everything on the page that is a fact about this project rather than a fact
// about the layout. Kept apart so the sections stay presentational and the two
// sibling sites can copy a section without dragging this repo's strings along.

import type { BenchmarkVariant } from './webgl-lab'

export const REPO_URL = 'https://github.com/OskarasM/three-dispose-guard'
export const NPM_URL = 'https://www.npmjs.com/package/three-dispose-guard'
export const INSTALL_COMMAND = 'npm i three-dispose-guard'
export const API_GUIDE_URL = `${REPO_URL}/blob/main/docs/api.md`
export const R3F_GUIDE_URL = `${REPO_URL}/blob/main/docs/r3f-guide.md`
export const METHOD_URL = `${REPO_URL}/blob/main/docs/methodology.md`

export const AUTHOR = {
  name: 'Oskaras Margevicius',
  github: 'https://github.com/OskarasM',
  linkedin: 'https://www.linkedin.com/in/oskaras-margevicius/',
} as const

/** The other two projects, each with what it does in one sentence. */
export const RELATED = [
  {
    href: 'https://scene-narrator-demo.vercel.app',
    label: 'scene-narrator',
    about: 'Describes moving 3D scenes in sentences a screen reader can read out.',
  },
  {
    href: 'https://realtime-3d-room.vercel.app',
    label: 'realtime-3d-room',
    about: 'A 3D room where visitors see each other move live.',
  },
] as const

/* The same three names as the hero demo, so a visitor who tried it recognises
   them in the tests. */
export const variantMeta: Record<BenchmarkVariant, { label: string; className: string }> = {
  unmanaged: { label: 'Never clean up', className: 'series-unmanaged' },
  naive: { label: 'Clean up immediately', className: 'series-naive' },
  native: { label: 'React Three Fiber', className: 'series-native' },
  guarded: { label: 'Dispose Guard', className: 'series-guarded' },
}

export const variants = Object.keys(variantMeta) as BenchmarkVariant[]

export const formatElapsed = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** How many products the shop comparison opens. */
export const PRODUCTS = 20

/** Three.js reports a missing context as "Error creating WebGL context", which
 *  tells a visitor nothing about what to do next. */
export function explain(caught: unknown, fallback: string): string {
  const message = caught instanceof Error ? caught.message : ''
  if (/webgl/i.test(message)) {
    return 'This needs WebGL 2, which is not available here. Try turning on hardware acceleration, or use another browser.'
  }
  return message ? `${fallback} ${message}` : fallback
}
