/* The hands-on demo in the hero.
 *
 * Three objects share one model (one geometry, one material, one texture). The
 * visitor removes and adds objects, and every click is applied to three separate
 * Three.js renderers, one per clean-up approach. Nothing here is simulated: the
 * counts are read from each renderer's own `info.memory`, and uploads are counted
 * by Three.js calling `texture.onUpdate`.
 *
 * Only the guarded world is drawn on the page. All three would look the same,
 * because Three.js uploads a deleted model again on the next frame while it still
 * has the source data. The counts are where the approaches differ, so the counts
 * are what the page shows.
 */

import {
  AmbientLight,
  BoxGeometry,
  DataTexture,
  DirectionalLight,
  Mesh,
  MeshLambertMaterial,
  NearestFilter,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { collectDisposableResources, createResourceRegistry } from 'three-dispose-guard'

export type Approach = 'never' | 'immediate' | 'guard'

const OBJECT_COUNT = 3

export interface ApproachReading {
  /** Models in graphics memory now, from `renderer.info.memory`. */
  inMemory: number
  /** Models uploaded since the demo started. */
  uploads: number
  /** The last click deleted the model while another object was still using it. */
  deletedWhileInUse: boolean
}

export interface SharedDemoState {
  /** Which of the three objects are on the page. */
  present: readonly boolean[]
  users: number
  lastAction: 'start' | 'add' | 'remove'
  approaches: Readonly<Record<Approach, ApproachReading>>
}

export interface SharedDemo {
  toggle: (index: number) => void
  reset: () => void
  destroy: () => void
}

interface Model {
  geometry: BoxGeometry
  material: MeshLambertMaterial
  texture: DataTexture
}

/* A plain square with a darker border and one marker cell. All three objects draw the same texture, and
   a crisp pattern makes that obvious in a way noise does not. */
function createModel(onUpload: () => void): Model {
  const size = 8
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const marker = x === 2 && y === 2
      const line = x === 0 || y === 0 || x === size - 1 || y === size - 1
      data.set(marker ? [255, 101, 69, 255] : line ? [142, 170, 38, 255] : [216, 255, 83, 255], (y * size + x) * 4)
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = NearestFilter
  texture.minFilter = NearestFilter
  texture.needsUpdate = true
  texture.onUpdate = onUpload
  // Lambert rather than Standard: Standard makes Three.js allocate a lighting
  // texture of its own, which would add one to every count on the page.
  return { geometry: new BoxGeometry(1, 1, 1), material: new MeshLambertMaterial({ map: texture }), texture }
}

function createWorld(approach: Approach, canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: approach === 'guard',
    powerPreference: 'low-power',
  })
  const scene = new Scene()
  const key = new DirectionalLight(0xffffff, 2.6)
  key.position.set(3, 5, 7)
  scene.add(new AmbientLight(0xffffff, 1.1), key)
  // Flat projection, so three copies of one model look like three copies.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 10

  const registry = createResourceRegistry({ mode: 'dispose' })
  const meshes: (Mesh | null)[] = Array.from({ length: OBJECT_COUNT }, () => null)
  const leases = new Map<number, ReturnType<typeof registry.acquire>>()
  // Real pages leak because something still points at the old model: a cache, a
  // store, a closure. Holding the references keeps this leak a real one.
  const loaded: Model[] = []
  let current: Model | null = null
  let uploads = 0
  let deletedWhileInUse = false

  const render = () => renderer.render(scene, camera)
  const users = () => meshes.filter(Boolean).length

  return {
    renderer,
    camera,
    meshes,
    render,
    add(index: number): Mesh {
      if (!current) {
        current = createModel(() => { uploads += 1 })
        if (approach === 'never') loaded.push(current)
      }
      const mesh = new Mesh(current.geometry, current.material)
      meshes[index] = mesh
      scene.add(mesh)
      if (approach === 'guard') {
        leases.set(index, registry.acquire(mesh, { ownership: 'owned', label: `object ${index + 1}` }))
      }
      deletedWhileInUse = false
      return mesh
    },
    remove(index: number) {
      const mesh = meshes[index]
      if (!mesh) return
      scene.remove(mesh)
      meshes[index] = null
      if (approach === 'guard') {
        leases.get(index)?.release()
        leases.delete(index)
      } else if (approach === 'immediate') {
        for (const resource of collectDisposableResources(mesh)) resource.dispose()
      }
      // Read before the next frame: rendering is what makes Three.js upload a
      // deleted model again and hide that it was gone.
      deletedWhileInUse = users() > 0 && renderer.info.memory.geometries === 0
      if (users() === 0) current = null
    },
    read: (): ApproachReading => ({
      inMemory: renderer.info.memory.geometries,
      uploads,
      deletedWhileInUse,
    }),
    clear() {
      for (let index = 0; index < OBJECT_COUNT; index += 1) this.remove(index)
      for (const model of loaded.splice(0)) {
        model.geometry.dispose()
        model.material.dispose()
        model.texture.dispose()
      }
      uploads = 0
      deletedWhileInUse = false
    },
    destroy() {
      this.clear()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

const ENTER_MS = 320
const REST = { x: 0.42, y: 0.62 }

export function mountSharedDemo(
  canvas: HTMLCanvasElement,
  onState: (state: SharedDemoState) => void,
): SharedDemo {
  const worlds = {
    never: createWorld('never', document.createElement('canvas')),
    immediate: createWorld('immediate', document.createElement('canvas')),
    guard: createWorld('guard', canvas),
  }
  const all = Object.values(worlds)
  const stage = worlds.guard
  for (const hidden of [worlds.never, worlds.immediate]) hidden.renderer.setSize(32, 32, false)
  stage.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let moved: { index: number | null; startedAt: number } | null = null

  /* Motion only ever answers a click: a new object grows in and the others make
     a quarter turn, which shows they are still being drawn. Nothing loops. */
  const pose = (progress: number) => {
    const eased = 1 - (1 - progress) ** 4
    const width = stage.camera.right * 2
    const size = Math.min(width / OBJECT_COUNT / 1.6, 2 / 1.8)
    stage.meshes.forEach((mesh, index) => {
      if (!mesh) return
      const entering = moved?.index === index || moved?.index === null
      mesh.position.x = (index - (OBJECT_COUNT - 1) / 2) * (width / OBJECT_COUNT)
      mesh.scale.setScalar(size * (entering ? Math.max(0.001, eased) : 1))
      mesh.rotation.set(REST.x, REST.y - (1 - eased) * (Math.PI / 2), 0)
    })
    stage.render()
  }

  const tick = (time: number) => {
    const progress = moved ? Math.min(1, (time - moved.startedAt) / ENTER_MS) : 1
    pose(Math.max(0, progress))
    if (progress >= 1) {
      moved = null
      frame = 0
      return
    }
    frame = requestAnimationFrame(tick)
  }

  const settle = (index: number | null, lastAction: SharedDemoState['lastAction']) => {
    cancelAnimationFrame(frame)
    frame = 0
    worlds.never.render()
    worlds.immediate.render()
    if (reducedMotion.matches) {
      moved = null
      pose(1)
    } else {
      moved = { index, startedAt: performance.now() }
      pose(0)
      frame = requestAnimationFrame(tick)
    }
    const present = stage.meshes.map(Boolean)
    onState({
      present,
      users: present.filter(Boolean).length,
      lastAction,
      approaches: {
        never: worlds.never.read(),
        immediate: worlds.immediate.read(),
        guard: worlds.guard.read(),
      },
    })
  }

  const start = () => {
    for (const world of all) {
      for (let index = 0; index < OBJECT_COUNT; index += 1) world.add(index)
    }
    settle(null, 'start')
  }

  const resize = () => {
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    stage.renderer.setSize(width, height, false)
    stage.camera.right = width / height
    stage.camera.left = -stage.camera.right
    stage.camera.updateProjectionMatrix()
    if (!moved) pose(1)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  start()

  return {
    toggle(index) {
      const adding = !stage.meshes[index]
      for (const world of all) {
        if (adding) world.add(index)
        else world.remove(index)
      }
      settle(adding ? index : -1, adding ? 'add' : 'remove')
    },
    reset() {
      for (const world of all) world.clear()
      start()
    },
    destroy() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      for (const world of all) world.destroy()
    },
  }
}
