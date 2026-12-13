/* The with and without comparison.
 *
 * A shop visitor opens products one after another. Each product's image is used
 * twice, by a main view and a small preview, and the main view closes first. The
 * same visit runs through three Three.js renderers at once, one per clean-up
 * approach, and the page shows what each one still holds and how often it had to
 * send an image to the graphics card.
 *
 * Times are left out on purpose. They depend on the machine and swing from run
 * to run, and drawing speed is not something clean-up changes. Counts are exact.
 */

import {
  BoxGeometry,
  DataTexture,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  WebGLRenderer,
} from 'three'
import { collectDisposableResources, createResourceRegistry } from 'three-dispose-guard'
import type { Approach } from './shared-demo'
import { PRODUCTS } from './site'

const IMAGE_SIDE = 1000
const IMAGE_BYTES = IMAGE_SIDE * IMAGE_SIDE * 4
/** Long enough per product to watch the squares fill. */
const STEP_MS = 90

export interface ShopReading {
  /** Images in graphics memory, from `renderer.info.memory.textures`. */
  held: number
  /** The size of those images, from their width and height. */
  heldBytes: number
  /** Images sent to the graphics card, counted by `texture.onUpdate`. */
  sent: number
}

export type ShopReadings = Readonly<Record<Approach, ShopReading>>

function createShop(approach: Approach) {
  const renderer = new WebGLRenderer({
    canvas: document.createElement('canvas'),
    antialias: false,
    powerPreference: 'low-power',
  })
  renderer.setSize(64, 64, false)
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 1, 0.1, 10)
  camera.position.z = 4
  const registry = createResourceRegistry({ mode: 'dispose' })
  let sent = 0

  const open = (texture: DataTexture) => {
    texture.needsUpdate = true
    texture.onUpdate = () => { sent += 1 }
    const geometry = new BoxGeometry(1, 1, 1)
    const material = new MeshBasicMaterial({ map: texture })
    return [-0.7, 0.7].map((x) => {
      const view = new Mesh(geometry, material)
      view.position.x = x
      scene.add(view)
      const lease = approach === 'guard' ? registry.acquire(view, { ownership: 'owned' }) : null
      return () => {
        scene.remove(view)
        lease?.release()
        if (approach === 'immediate') {
          for (const resource of collectDisposableResources(view)) resource.dispose()
        }
      }
    })
  }

  return {
    visit(image: Uint8Array<ArrayBuffer>) {
      const views = open(new DataTexture(image, IMAGE_SIDE, IMAGE_SIDE, RGBAFormat))
      renderer.render(scene, camera)
      for (const close of views) {
        close()
        renderer.render(scene, camera)
      }
    },
    read: (): ShopReading => {
      const held = renderer.info.memory.textures
      return { held, heldBytes: held * IMAGE_BYTES, sent }
    },
    // Losing the context is what frees the images the leaking shop still holds.
    destroy() {
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

export async function runShopVisit(
  onProduct: (opened: number, readings: ShopReadings) => void,
  isCancelled: () => boolean,
): Promise<void> {
  const shops: Partial<Record<Approach, ReturnType<typeof createShop>>> = {}
  try {
    const never = shops.never = createShop('never')
    const immediate = shops.immediate = createShop('immediate')
    const guard = shops.guard = createShop('guard')
    // One buffer, repainted for each product: the comparison is about graphics
    // memory, and a phone should not have to hold every image twice for it.
    const image = new Uint8Array(IMAGE_BYTES)

    for (let product = 1; product <= PRODUCTS; product += 1) {
      const startedAt = performance.now()
      image.fill((product * 37) % 256)
      for (const shop of [never, immediate, guard]) shop.visit(image)
      onProduct(product, { never: never.read(), immediate: immediate.read(), guard: guard.read() })
      const rest = Math.max(0, STEP_MS - (performance.now() - startedAt))
      await new Promise((resolve) => setTimeout(resolve, rest))
      if (isCancelled()) return
    }
  } finally {
    for (const shop of Object.values(shops)) shop.destroy()
  }
}
