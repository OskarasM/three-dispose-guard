import {
  AmbientLight,
  BoxGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Group,
  MeshBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
} from 'three'
import {
  collectDisposableResources,
  createResourceRegistry,
} from 'three-dispose-guard'

export interface MemorySample {
  cycle: number
  geometries: number
  textures: number
  programs: number
}

export interface VariantReport {
  samples: MemorySample[]
  final: MemorySample
  peak: MemorySample
}

export interface BenchmarkReport {
  cycles: number
  unmanaged: VariantReport
  naive: VariantReport
  native: VariantReport
  guarded: VariantReport
  renderer: string
  browser: string
  measuredAt: string
}

export interface SharedAssetProof {
  actualWebGLTextureCreated: boolean
  survivedFirstRelease: boolean
  disposedAfterLastRelease: boolean
  disposeEventsAfterFirstRelease: number
  disposeEventsAfterLastRelease: number
  eagerInvalidatedSharedHandle: boolean
  unmanagedRetainedAfterFinalUnmount: boolean
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

function seededByte(seed: number, offset: number): number {
  const x = Math.sin(seed * 12.9898 + offset * 78.233) * 43_758.5453
  return Math.floor((x - Math.floor(x)) * 255)
}

function createTexture(seed: number): DataTexture {
  const size = 16
  const data = new Uint8Array(size * size * 4)
  for (let index = 0; index < size * size; index += 1) {
    data[index * 4] = seededByte(seed, index)
    data[index * 4 + 1] = seededByte(seed + 11, index)
    data[index * 4 + 2] = seededByte(seed + 29, index)
    data[index * 4 + 3] = 255
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.needsUpdate = true
  return texture
}

function createCycleGroup(cycle: number): Group {
  const group = new Group()
  const positions = [-1.8, -0.6, 0.6, 1.8]

  for (let index = 0; index < positions.length; index += 1) {
    const geometry = index % 2 === 0
      ? new BoxGeometry(0.62, 0.62, 0.62, 6, 6, 6)
      : new SphereGeometry(0.42, 18, 12)
    const map = createTexture(cycle * 10 + index)
    const material = new MeshStandardMaterial({
      map,
      roughness: 0.34,
      metalness: 0.18,
      color: new Color().setHSL(((cycle + index) % 20) / 20, 0.72, 0.58),
    })
    const mesh = new Mesh(geometry, material)
    mesh.position.set(positions[index], index % 2 === 0 ? 0.24 : -0.24, 0)
    mesh.rotation.set(cycle * 0.04, index * 0.45, 0)
    group.add(mesh)
  }

  return group
}

function readSample(renderer: WebGLRenderer, cycle: number): MemorySample {
  return {
    cycle,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    programs: renderer.info.programs?.length ?? 0,
  }
}

function peakSample(samples: MemorySample[]): MemorySample {
  return samples.reduce(
    (peak, sample) => ({
      cycle: sample.cycle,
      geometries: Math.max(peak.geometries, sample.geometries),
      textures: Math.max(peak.textures, sample.textures),
      programs: Math.max(peak.programs, sample.programs),
    }),
    { cycle: 0, geometries: 0, textures: 0, programs: 0 },
  )
}

function rendererName(renderer: WebGLRenderer): string {
  const gl = renderer.getContext()
  const extension = gl.getExtension('WEBGL_debug_renderer_info')
  if (!extension) return 'WebGL 2 renderer hidden by browser'
  return gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) as string
}

export type BenchmarkVariant = 'unmanaged' | 'naive' | 'native' | 'guarded'

async function runVariant(
  cycles: number,
  variant: Exclude<BenchmarkVariant, 'native'>,
  onSample?: (sample: MemorySample) => void,
): Promise<{ report: VariantReport; renderer: string }> {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 128
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
  renderer.setSize(192, 128, false)

  const scene = new Scene()
  scene.add(new AmbientLight(0xffffff, 1.2))
  const light = new DirectionalLight(0xffffff, 2.4)
  light.position.set(2, 4, 5)
  scene.add(light)
  const camera = new PerspectiveCamera(45, 1.5, 0.1, 30)
  camera.position.set(0, 0, 6)
  const registry = createResourceRegistry({ mode: 'dispose' })
  const samples: MemorySample[] = []
  const hardware = rendererName(renderer)

  for (let cycle = 1; cycle <= cycles; cycle += 1) {
    const group = createCycleGroup(cycle)
    const lease = variant === 'guarded'
      ? registry.acquire(group, { ownership: 'owned', label: `cycle ${cycle}` })
      : null

    scene.add(group)
    renderer.render(scene, camera)
    scene.remove(group)
    if (lease) {
      lease.release()
    } else if (variant === 'naive') {
      for (const resource of collectDisposableResources(group)) resource.dispose()
    }
    renderer.render(scene, camera)

    const sample = readSample(renderer, cycle)
    samples.push(sample)
    onSample?.(sample)
    if (cycle % 4 === 0) await nextFrame()
  }

  const final = samples.at(-1) ?? readSample(renderer, 0)
  const report = { samples, final, peak: peakSample(samples) }
  renderer.dispose()
  renderer.forceContextLoss()
  return { report, renderer: hardware }
}

function createNativeCycleElement(
  createElement: typeof import('react').createElement,
  cycle: number,
): import('react').ReactElement {
  const positions = [-1.8, -0.6, 0.6, 1.8]

  return createElement(
    'group',
    { key: `cycle-${cycle}` },
    createElement('ambientLight', { intensity: 1.2 }),
    createElement('directionalLight', { intensity: 2.4, position: [2, 4, 5] }),
    ...positions.map((position, index) => {
      const size = 16
      const data = new Uint8Array(size * size * 4)
      for (let pixel = 0; pixel < size * size; pixel += 1) {
        data[pixel * 4] = seededByte(cycle * 10 + index, pixel)
        data[pixel * 4 + 1] = seededByte(cycle * 10 + index + 11, pixel)
        data[pixel * 4 + 2] = seededByte(cycle * 10 + index + 29, pixel)
        data[pixel * 4 + 3] = 255
      }

      return createElement(
        'mesh',
        {
          key: `mesh-${cycle}-${index}`,
          position: [position, index % 2 === 0 ? 0.24 : -0.24, 0],
          rotation: [cycle * 0.04, index * 0.45, 0],
        },
        createElement(index % 2 === 0 ? 'boxGeometry' : 'sphereGeometry', {
          args: index % 2 === 0
            ? [0.62, 0.62, 0.62, 6, 6, 6]
            : [0.42, 18, 12],
        }),
        createElement(
          'meshStandardMaterial',
          {
            roughness: 0.34,
            metalness: 0.18,
            color: new Color().setHSL(((cycle + index) % 20) / 20, 0.72, 0.58).getHex(),
          },
          createElement('dataTexture', {
            attach: 'map',
            args: [data, size, size, RGBAFormat],
            needsUpdate: true,
          }),
        ),
      )
    }),
  )
}

async function runNativeR3FVariant(
  cycles: number,
  onSample?: (sample: MemorySample) => void,
): Promise<{ report: VariantReport; renderer: string }> {
  const [{ createElement }, { createRoot, flushSync }] = await Promise.all([
    import('react'),
    import('@react-three/fiber'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 128
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
  renderer.setSize(192, 128, false)
  const hardware = rendererName(renderer)
  const samples: MemorySample[] = []
  const root = createRoot(canvas)
  let store: ReturnType<typeof root.render> | undefined
  const actEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean
  }
  const previousActEnvironment = Object.getOwnPropertyDescriptor(
    actEnvironment,
    'IS_REACT_ACT_ENVIRONMENT',
  )

  await root.configure({
    gl: renderer,
    frameloop: 'never',
    dpr: 1,
    size: { width: 192, height: 128, top: 0, left: 0 },
    camera: { fov: 45, position: [0, 0, 6] },
  })

  Object.defineProperty(actEnvironment, 'IS_REACT_ACT_ENVIRONMENT', {
    configurable: true,
    value: true,
  })

  try {
    for (let cycle = 1; cycle <= cycles; cycle += 1) {
      flushSync(() => {
        store = root.render(createNativeCycleElement(createElement, cycle))
      })
      if (!store) throw new Error('R3F did not return a renderer store')
      const state = store.getState()
      state.gl.render(state.scene, state.camera)

      flushSync(() => root.render(null))
      state.gl.render(state.scene, state.camera)

      const sample = readSample(renderer, cycle)
      samples.push(sample)
      onSample?.(sample)
      if (cycle % 4 === 0) await nextFrame()
    }
  } finally {
    root.unmount()
    await new Promise((resolve) => setTimeout(resolve, 520))
    if (previousActEnvironment) {
      Object.defineProperty(
        actEnvironment,
        'IS_REACT_ACT_ENVIRONMENT',
        previousActEnvironment,
      )
    } else {
      delete actEnvironment.IS_REACT_ACT_ENVIRONMENT
    }
  }

  const final = samples.at(-1) ?? readSample(renderer, 0)
  return {
    report: { samples, final, peak: peakSample(samples) },
    renderer: hardware,
  }
}
export async function runBenchmark(
  cycles = 50,
  callbacks?: {
    onUnmanagedSample?: (sample: MemorySample) => void
    onNaiveSample?: (sample: MemorySample) => void
    onNativeSample?: (sample: MemorySample) => void
    onGuardedSample?: (sample: MemorySample) => void
  },
): Promise<BenchmarkReport> {
  const boundedCycles = Math.min(100, Math.max(1, Math.round(cycles)))
  const unmanaged = await runVariant(boundedCycles, 'unmanaged', callbacks?.onUnmanagedSample)
  const naive = await runVariant(boundedCycles, 'naive', callbacks?.onNaiveSample)
  const native = await runNativeR3FVariant(boundedCycles, callbacks?.onNativeSample)
  const guarded = await runVariant(boundedCycles, 'guarded', callbacks?.onGuardedSample)

  return {
    cycles: boundedCycles,
    unmanaged: unmanaged.report,
    naive: naive.report,
    native: native.report,
    guarded: guarded.report,
    renderer: guarded.renderer,
    browser: navigator.userAgent,
    measuredAt: new Date().toISOString(),
  }
}

interface SharedCounterfactualWorld {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  texture: DataTexture
  left: Mesh
  right: Mesh
}

function createSharedCounterfactualWorld(
  seed: number,
  MaterialType: typeof MeshStandardMaterial | typeof MeshBasicMaterial = MeshStandardMaterial,
): SharedCounterfactualWorld {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const renderer = new WebGLRenderer({ canvas, antialias: false })
  renderer.setSize(96, 96, false)
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 1, 0.1, 10)
  camera.position.z = 4
  const texture = createTexture(seed)
  const geometry = new BoxGeometry(0.8, 0.8, 0.8)
  const material = new MaterialType({ map: texture })
  const left = new Mesh(geometry, material)
  const right = new Mesh(geometry, material)
  left.position.x = -0.6
  right.position.x = 0.6
  scene.add(new AmbientLight(0xffffff, 2), left, right)
  return { renderer, scene, camera, texture, left, right }
}

function closeCounterfactualWorld(world: SharedCounterfactualWorld): void {
  world.renderer.dispose()
  world.renderer.forceContextLoss()
}
export function runSharedAssetProof(): SharedAssetProof {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const renderer = new WebGLRenderer({ canvas, antialias: false })
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 1, 0.1, 10)
  camera.position.z = 4

  const texture = createTexture(404)
  const geometry = new BoxGeometry(0.8, 0.8, 0.8)
  const material = new MeshStandardMaterial({ map: texture })
  const left = new Mesh(geometry, material)
  const right = new Mesh(geometry, material)
  left.position.x = -0.6
  right.position.x = 0.6
  scene.add(new AmbientLight(0xffffff, 2), left, right)

  const registry = createResourceRegistry({ mode: 'dispose' })
  const leftLease = registry.acquire(left, { ownership: 'owned', label: 'left mesh' })
  const rightLease = registry.acquire(right, { ownership: 'owned', label: 'right mesh' })
  renderer.render(scene, camera)

  const webGLTexture = (renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }).__webglTexture
  scene.remove(left)
  leftLease.release()
  renderer.render(scene, camera)
  const handleAfterFirstRelease = (
    renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  const eventsAfterFirst = registry.snapshot().events.filter((event) => event.type === 'disposed').length

  scene.remove(right)
  rightLease.release()
  renderer.render(scene, camera)
  const handleAfterLastRelease = (
    renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  const eventsAfterLast = registry.snapshot().events.filter((event) => event.type === 'disposed').length
  const eager = createSharedCounterfactualWorld(405)
  eager.renderer.render(eager.scene, eager.camera)
  const eagerOriginal = (
    eager.renderer.properties.get(eager.texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  eager.scene.remove(eager.left)
  for (const resource of collectDisposableResources(eager.left)) resource.dispose()
  const eagerAfterFirst = (
    eager.renderer.properties.get(eager.texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  const eagerInvalidatedSharedHandle = Boolean(eagerOriginal && eagerAfterFirst === undefined)
  closeCounterfactualWorld(eager)

  const unmanaged = createSharedCounterfactualWorld(406)
  unmanaged.renderer.render(unmanaged.scene, unmanaged.camera)
  const unmanagedOriginal = (
    unmanaged.renderer.properties.get(unmanaged.texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  unmanaged.scene.remove(unmanaged.left, unmanaged.right)
  unmanaged.renderer.render(unmanaged.scene, unmanaged.camera)
  const unmanagedAfterFinalUnmount = (
    unmanaged.renderer.properties.get(unmanaged.texture) as { __webglTexture?: WebGLTexture }
  ).__webglTexture
  const unmanagedRetainedAfterFinalUnmount = Boolean(
    unmanagedOriginal && unmanagedAfterFinalUnmount === unmanagedOriginal
  )
  closeCounterfactualWorld(unmanaged)

  const proof = {
    actualWebGLTextureCreated: Boolean(webGLTexture),
    survivedFirstRelease: Boolean(webGLTexture && handleAfterFirstRelease === webGLTexture),
    disposedAfterLastRelease: handleAfterLastRelease === undefined,
    eagerInvalidatedSharedHandle,
    unmanagedRetainedAfterFinalUnmount,
    disposeEventsAfterFirstRelease: eventsAfterFirst,
    disposeEventsAfterLastRelease: eventsAfterLast,
  }

  renderer.dispose()
  renderer.forceContextLoss()
  return proof
}

export interface EarlyDeleteProof {
  /** Geometries plus textures right after an early dispose, before the next frame. */
  countAfterDelete: number
  /** The same count one frame later, with one object still on screen. */
  countNextFrame: number
  /** The next frame had to create a new WebGL texture. */
  uploadedAgain: boolean
  /** With the source data already freed, the next frame could not be drawn. */
  failsWithoutSourceData: boolean
}

/* What really happens when a shared asset is deleted too early. While Three.js
   still has the source data it uploads the asset again, so nothing looks wrong.
   An application that freed that data to save memory gets an error instead. The
   page states both, so both are checked here. */
export function runEarlyDeleteProof(): EarlyDeleteProof {
  const total = (renderer: WebGLRenderer) =>
    renderer.info.memory.geometries + renderer.info.memory.textures
  const handle = (world: SharedCounterfactualWorld) =>
    (world.renderer.properties.get(world.texture) as { __webglTexture?: WebGLTexture }).__webglTexture
  const deleteEarly = (world: SharedCounterfactualWorld) => {
    world.scene.remove(world.left)
    for (const resource of collectDisposableResources(world.left)) resource.dispose()
  }

  const kept = createSharedCounterfactualWorld(407, MeshBasicMaterial)
  kept.renderer.render(kept.scene, kept.camera)
  const original = handle(kept)
  deleteEarly(kept)
  const countAfterDelete = total(kept.renderer)
  kept.renderer.render(kept.scene, kept.camera)
  const countNextFrame = total(kept.renderer)
  const uploadedAgain = Boolean(original && handle(kept) && handle(kept) !== original)
  closeCounterfactualWorld(kept)

  const freed = createSharedCounterfactualWorld(408, MeshBasicMaterial)
  freed.renderer.render(freed.scene, freed.camera)
  for (const attribute of Object.values(freed.right.geometry.attributes)) {
    ;(attribute as { array: unknown }).array = null
  }
  deleteEarly(freed)
  let failsWithoutSourceData = false
  try {
    freed.renderer.render(freed.scene, freed.camera)
  } catch {
    failsWithoutSourceData = true
  }
  closeCounterfactualWorld(freed)

  return { countAfterDelete, countNextFrame, uploadedAgain, failsWithoutSourceData }
}
