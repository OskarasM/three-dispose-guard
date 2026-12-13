import { useEffect, useRef, useState } from 'react'
import type {
  Approach,
  ApproachReading,
  SharedDemo as SharedDemoHandle,
  SharedDemoState,
} from '../shared-demo'

const approaches: readonly { id: Approach; label: string; rule: string }[] = [
  { id: 'never', label: 'Never clean up', rule: 'Nothing is ever deleted.' },
  { id: 'immediate', label: 'Clean up immediately', rule: 'Deletes the model when any object leaves.' },
  { id: 'guard', label: 'Dispose Guard', rule: 'Deletes the model after the last object leaves.' },
]

const slots = [0, 1, 2] as const

const objects = (count: number) => (count === 1 ? '1 object' : `${count} objects`)

/** What just happened to the model, in one sentence, from the live counts. */
function statusFor(id: Approach, reading: ApproachReading, state: SharedDemoState): { text: string; bad?: boolean } {
  const { users, lastAction } = state
  const unused = reading.inMemory - (users > 0 ? 1 : 0)

  if (id === 'never' && unused > 0) {
    if (users > 0) return { text: `1 in use, ${unused} left over that nobody uses.`, bad: true }
    return {
      text: unused === 1 ? 'Nobody uses it, but it is still there.' : `Nobody uses any of these ${unused}, but they are still there.`,
      bad: true,
    }
  }
  if (reading.deletedWhileInUse) {
    return { text: 'Deleted while in use, then uploaded again.', bad: true }
  }
  if (users === 0) return { text: id === 'guard' ? 'Deleted after the last object left.' : 'Deleted.' }
  // Never clean up does not keep the model for a reason, so it claims none.
  if (lastAction === 'remove' && id !== 'never') {
    return { text: `Kept, because ${objects(users)} still ${users === 1 ? 'needs' : 'need'} it.` }
  }
  return { text: `In use by ${objects(users)}.` }
}

function instructionFor(state: SharedDemoState | null): string {
  if (!state || state.lastAction === 'start') return 'Remove them one at a time and watch the memory.'
  if (state.users === 0) return 'All gone. Now add one back, which loads the model again.'
  if (state.lastAction === 'remove') return 'Keep going until all three are gone.'
  return state.approaches.never.inMemory > 1
    ? 'Never clean up still holds the old copy. Each round adds another.'
    : 'Remove them all to see what stays behind.'
}

/** One square per model in memory: filled while in use, orange when nobody uses
 *  it. The number beside it carries the same fact. */
function MemoryBlocks({ inMemory, users }: { inMemory: number; users: number }) {
  const shown = Math.min(inMemory, 4)
  return (
    <span className="memory-blocks" aria-hidden="true">
      {Array.from({ length: shown }, (_, index) => (
        <i key={index} className={users > 0 && index === shown - 1 ? 'is-used' : 'is-unused'} />
      ))}
    </span>
  )
}

export function SharedDemo() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const demo = useRef<SharedDemoHandle | null>(null)
  const [state, setState] = useState<SharedDemoState | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Asked before Three.js is fetched, so a browser without WebGL 2 does not
    // download a library for a demo it cannot run. Three.js picks this same
    // context up again, so the options have to be the ones it would ask for.
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    })
    if (!context) {
      setUnavailable(true)
      return
    }

    let cancelled = false
    const onLost = () => { if (!cancelled) setUnavailable(true) }
    canvas.addEventListener('webglcontextlost', onLost)
    void import('../shared-demo')
      .then(({ mountSharedDemo }) => {
        if (!cancelled) demo.current = mountSharedDemo(canvas, setState)
      })
      .catch(() => { if (!cancelled) setUnavailable(true) })

    return () => {
      cancelled = true
      canvas.removeEventListener('webglcontextlost', onLost)
      demo.current?.destroy()
      demo.current = null
    }
  }, [])

  const live = unavailable ? null : state
  const spoken = live
    ? `${objects(live.users)} using the model. ${approaches.map(({ id, label }) =>
      `${label}: ${live.approaches[id].inMemory} in memory. ${statusFor(id, live.approaches[id], live).text}`).join(' ')}`
    : ''

  return (
    <section className="shared-demo" aria-labelledby="demo-title">
      <div className="demo-head">
        <h2 id="demo-title">Try it: three objects share one model</h2>
        {!unavailable && (
          <button className="text-button" type="button" disabled={!live} onClick={() => demo.current?.reset()}>
            Start again
          </button>
        )}
        <p>{unavailable ? 'This demo needs WebGL 2, which is not available here.' : instructionFor(live)}</p>
      </div>

      {!unavailable && (
        <div className="demo-stage">
          <canvas ref={canvasRef} aria-hidden="true" />
          <ul className="demo-objects">
            {slots.map((index) => {
              const present = live?.present[index] ?? true
              return (
                <li key={index} className={present ? undefined : 'is-gone'}>
                  <span className="demo-object-state">{present ? 'Using it' : 'Removed'}</span>
                  <button
                    className="text-button"
                    type="button"
                    disabled={!live}
                    aria-label={`${present ? 'Remove' : 'Add'} object ${index + 1}`}
                    onClick={() => demo.current?.toggle(index)}
                  >
                    {present ? 'Remove' : 'Add'}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <table className="demo-table">
        <caption className="sr-only">What each clean-up approach does with the shared model</caption>
        <thead>
          <tr>
            <th scope="col">Approach</th>
            <th scope="col">In memory</th>
            <th scope="col">Uploads</th>
          </tr>
        </thead>
        <tbody>
          {approaches.map(({ id, label, rule }) => {
            const reading = live?.approaches[id]
            const status = live && reading ? statusFor(id, reading, live) : { text: rule }
            return (
              <tr key={id} data-approach={id}>
                <th scope="row">
                  {label}
                  <span className={status.bad ? 'demo-status is-bad' : 'demo-status'}>{status.text}</span>
                </th>
                <td>
                  <strong>{reading?.inMemory ?? '-'}</strong>
                  {live && reading && <MemoryBlocks inMemory={reading.inMemory} users={live.users} />}
                </td>
                <td><strong>{reading?.uploads ?? '-'}</strong></td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <p className="demo-note">
        {unavailable
          ? 'In a browser with WebGL 2, the dashes become live counts from Three.js.'
          : 'Live counts from Three.js in this browser. Deleting too early does not break the picture here, because Three.js still has the original and uploads it again.'}
      </p>
      <p className="sr-only" role="status" aria-live="polite">{spoken}</p>
    </section>
  )
}
