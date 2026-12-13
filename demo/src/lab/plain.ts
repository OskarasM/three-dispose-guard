/* Turns a finished report into one sentence and a short list.
 *
 * Every line is read from the report's own assertions and counts, so a test that
 * fails in somebody's browser says so here instead of showing the usual answer.
 */

import type { ScenarioId } from '../research-model'
import { variantMeta, variants } from '../site'
import type { BenchmarkVariant } from '../webgl-lab'
import type { ScenarioReport } from '../research-lab'

export type Tone = 'good' | 'bad' | 'plain'

export interface ResultRow {
  label: string
  variant?: BenchmarkVariant
  outcome?: string
  tone?: Tone
}

export interface PlainResult {
  verdict: string
  note?: string
  passed: boolean
  rows: readonly ResultRow[]
}

interface Check {
  label: string
  variant?: BenchmarkVariant
  /** The assertion in the report this line stands for. */
  assertion: string
  outcome: string
  tone: Tone
}

interface PlainTest {
  /** Shown before a run: what to look for. No numbers, because there are none yet. */
  preview: string
  verdict: string
  note?: string
  checks: readonly Check[]
}

const tests: Record<'shared' | 'cache' | 'in-flight', PlainTest> = {
  shared: {
    preview: 'You will see what each approach does to the image when the first object leaves.',
    verdict: 'Dispose Guard kept the image until the second object had gone. Cleaning up immediately deleted it too early.',
    note: 'Three.js can upload a deleted image again if it still has the original, so this often costs repeated work and looks fine. If the app has already freed the original, Three.js throws an error.',
    checks: [
      {
        label: variantMeta.unmanaged.label,
        variant: 'unmanaged',
        assertion: 'Without clean-up, the texture stayed in memory',
        outcome: 'Still in memory after both objects had gone',
        tone: 'bad',
      },
      {
        label: variantMeta.naive.label,
        variant: 'naive',
        assertion: 'Immediate clean-up deleted a texture still in use',
        outcome: 'Deleted while one object still needed it',
        tone: 'bad',
      },
      {
        label: variantMeta.guarded.label,
        variant: 'guarded',
        assertion: 'Dispose Guard deleted it after the last object left',
        outcome: 'Deleted once, after the last object left',
        tone: 'good',
      },
    ],
  },
  cache: {
    preview: 'You will see whether the model is still in graphics memory after each step.',
    verdict: 'The model stayed ready while no object was using it, and was deleted once when the app let it go.',
    checks: [
      { label: 'One of two objects removed', assertion: 'First user released safely', outcome: 'Model kept for the other', tone: 'good' },
      { label: 'Both objects removed', assertion: 'Cache outlived all users', outcome: 'Model kept, ready to use again', tone: 'good' },
      { label: 'One object brought back', assertion: 'Remount reused the allocation', outcome: 'Same copy used again', tone: 'good' },
      { label: 'App lets the model go', assertion: 'Final eviction disposed once', outcome: 'Model deleted once', tone: 'good' },
    ],
  },
  'in-flight': {
    preview: 'You will see what happens to a model nobody wants by the time it arrives.',
    verdict: 'The late model was deleted and did not go back into the cache.',
    checks: [
      { label: 'Model starts loading', assertion: 'Pending request observed', outcome: 'Dispose Guard is tracking it', tone: 'good' },
      { label: 'Cancelled, then it arrives', assertion: 'Late result did not re-enter cache', outcome: 'Kept out of the cache', tone: 'good' },
      { label: 'The late model', assertion: 'Late resources were cleaned', outcome: 'Deleted', tone: 'good' },
    ],
  },
}

const isCheckTest = (id: ScenarioId): id is keyof typeof tests => id in tests

export function previewFor(id: ScenarioId): { text: string; rows: readonly ResultRow[] } {
  if (!isCheckTest(id)) {
    return {
      text: 'You will see one line for each approach. A line that climbs means memory is filling up. A flat line means it is being freed.',
      rows: variants.map((variant) => ({ label: variantMeta[variant].label, variant })),
    }
  }
  return {
    text: tests[id].preview,
    rows: tests[id].checks.map(({ label, variant }) => ({ label, variant })),
  }
}

export function plainResult(report: ScenarioReport): PlainResult {
  const failed = report.assertions.filter((assertion) => !assertion.passed)
  const failure = failed.length > 0
    ? `This test did not go as expected in this browser. ${failed.length} of ${report.assertions.length} checks failed.`
    : null

  if (report.benchmark) {
    const totals = report.benchmark
    const left = (variant: BenchmarkVariant) =>
      totals[variant].final.geometries + totals[variant].final.textures
    const onlyTexture = totals.guarded.final.geometries === 0 && totals.guarded.final.textures === 1
    return {
      passed: !failure,
      verdict: failure
        ?? `Without clean-up, ${left('unmanaged')} items were still in graphics memory. With Dispose Guard, ${left('guarded')} ${left('guarded') === 1 ? 'was' : 'were'}.`,
      note: failure
        ? undefined
        : `The other two clean-up approaches worked too. When nothing is shared, you do not need this library.${onlyTexture ? ' The 1 left is a lighting texture Three.js makes for itself.' : ''}`,
      rows: variants.map((variant) => ({
        label: variantMeta[variant].label,
        variant,
        outcome: `${left(variant)} left`,
        tone: left(variant) > 2 ? 'bad' : 'plain',
      })),
    }
  }

  const test = isCheckTest(report.scenario) ? tests[report.scenario] : null
  return {
    passed: !failure,
    verdict: failure ?? test?.verdict ?? 'All checks passed.',
    note: failure ? undefined : test?.note,
    rows: (test?.checks ?? []).map((check) => {
      const passed = report.assertions.find((item) => item.label === check.assertion)?.passed === true
      return {
        label: check.label,
        variant: check.variant,
        outcome: passed ? check.outcome : 'Did not go as expected',
        tone: passed ? check.tone : 'bad',
      }
    }),
  }
}
