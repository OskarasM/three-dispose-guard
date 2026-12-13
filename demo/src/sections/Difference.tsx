import { useEffect, useRef, useState } from 'react'
import { ArrowIcon } from '../chrome'
import type { Approach } from '../shared-demo'
import type { ShopReading, ShopReadings } from '../shop-demo'
import { PRODUCTS, explain, variantMeta } from '../site'

const shops: readonly { id: Approach; label: string; rule: string }[] = [
  { id: 'never', label: variantMeta.unmanaged.label, rule: 'Closed products are never deleted.' },
  { id: 'immediate', label: variantMeta.naive.label, rule: 'Deletes the image when the main view closes.' },
  { id: 'guard', label: variantMeta.guarded.label, rule: 'Deletes the image when the preview closes too.' },
]

const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`
const images = (count: number) => (count === 1 ? '1 image' : `${count} images`)

function verdictFor({ never, immediate, guard }: ShopReadings): string {
  const kept = `With every product closed, never cleaning up still held ${images(never.held)} (${megabytes(never.heldBytes)}). Dispose Guard held ${guard.held === 0 ? 'none' : images(guard.held)}.`
  return immediate.sent > guard.sent
    ? `${kept} Cleaning up immediately sent ${images(immediate.sent)} to the graphics card, where Dispose Guard sent ${guard.sent}.`
    : kept
}

function Shop({ label, rule, reading, repeated }: {
  label: string
  rule: string
  reading?: ShopReading
  /** Images were sent more than once. */
  repeated: boolean
}) {
  return (
    <li>
      <h3>{label}</h3>
      <p className="shop-rule">{rule}</p>
      <div className="shop-squares" aria-hidden="true">
        {Array.from({ length: PRODUCTS }, (_, index) => (
          <i key={index} className={reading && index < reading.held ? 'is-held' : undefined} />
        ))}
      </div>
      <dl>
        <div>
          <dt>Still in memory</dt>
          <dd className={reading?.held ? 'is-bad' : undefined}>
            {reading ? `${images(reading.held)}, ${megabytes(reading.heldBytes)}` : '-'}
          </dd>
        </div>
        <div>
          <dt>Sent to graphics card</dt>
          <dd className={repeated ? 'is-bad' : undefined}>{reading ? `${reading.sent} times` : '-'}</dd>
        </div>
      </dl>
    </li>
  )
}

/** The same visit with and without the library, at a size where it matters. */
export function Difference() {
  const [readings, setReadings] = useState<ShopReadings | null>(null)
  const [opened, setOpened] = useState(0)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unmounted = useRef(false)

  useEffect(() => {
    unmounted.current = false
    return () => { unmounted.current = true }
  }, [])

  const start = async () => {
    setRunning(true)
    setReadings(null)
    setOpened(0)
    setError(null)
    try {
      const { runShopVisit } = await import('../shop-demo')
      await runShopVisit((count, next) => {
        setOpened(count)
        setReadings(next)
      }, () => unmounted.current)
    } catch (caught) {
      setReadings(null)
      setError(explain(caught, 'The comparison could not run.'))
    } finally {
      setRunning(false)
    }
  }

  const done = readings !== null && !running
  const bad = error !== null

  return (
    <section id="difference" className="difference section-shell" aria-labelledby="difference-title">
      <div className="difference-head">
        <div>
          <h2 id="difference-title">What difference does it make?</h2>
          <p>
            Picture a shop page. A visitor opens {PRODUCTS} products, one after another. Each
            product has one image, used by a main view and a small preview.
          </p>
        </div>
        <button className="button button-primary" type="button" onClick={() => void start()} disabled={running}>
          {running ? `Product ${opened} of ${PRODUCTS}` : done ? 'Open them again' : `Open ${PRODUCTS} products`}
          {!running && <ArrowIcon />}
        </button>
      </div>

      <ul className="shops">
        {shops.map(({ id, label, rule }) => (
          <Shop
            key={id}
            label={label}
            rule={rule}
            reading={readings?.[id]}
            repeated={(readings?.[id].sent ?? 0) > opened}
          />
        ))}
      </ul>

      <div className="difference-result">
        <p className={bad ? 'is-bad' : undefined} role="status" aria-live="polite">
          {error ?? (done ? verdictFor(readings) : running ? 'Opening and closing products...' : 'A square fills in when an image is left behind after its product was closed.')}
        </p>
        <p>
          It saves memory and repeated uploads. It does not make drawing faster, so a page
          that never cleans up can look fine until the memory runs out. Sizes here are the
          images' own data, because the WebGL renderer in Three.js counts images and does not
          report bytes.
        </p>
      </div>
    </section>
  )
}
