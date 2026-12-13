/* The page: state, the three async operations, and the order of the sections.
 *
 * Everything that draws is in sections/ and lab/, everything portable is in
 * chrome/. What stays here is the part that genuinely cannot move: one guard
 * against concurrent runs, and the derived strings the live regions announce.
 */

import { useEffect, useRef, useState } from 'react'
import { SiteFooter, SiteHeader } from './chrome'
import { Hero } from './sections/Hero'
import { Difference } from './sections/Difference'
import { Lab } from './sections/Lab'
import { QuickStart } from './sections/QuickStart'
import { BuiltBy, Decide, Limits } from './sections/Static'
import { PAGE_CYCLES, type ScenarioId } from './research-model'
import { REPO_URL, explain, formatElapsed } from './site'
import type { BenchmarkVariant, MemorySample } from './webgl-lab'
import type { ResearchSuite, ScenarioReport } from './research-lab'

const BRAND = ['dispose', 'guard'] as const

const NAV = [
  { href: '#difference', label: 'The difference' },
  { href: '#lab', label: 'Tests' },
  { href: '#need', label: 'Do I need this?' },
  { href: '#quickstart', label: 'Set it up' },
  { href: '#author', label: 'Author' },
] as const

const SIBLING_SITES = [
  { href: 'https://scene-narrator-demo.vercel.app', label: 'scene-narrator' },
  { href: 'https://realtime-3d-room.vercel.app', label: 'realtime-3d-room' },
] as const

export function ResearchApp() {
  const [selected, setSelected] = useState<ScenarioId>('unique')
  const [report, setReport] = useState<ScenarioReport | null>(null)
  const [series, setSeries] = useState<Partial<Record<BenchmarkVariant, MemorySample[]>>>({})
  const [suite, setSuite] = useState<ResearchSuite | null>(null)
  const [running, setRunning] = useState(false)
  const [suiteRunning, setSuiteRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suiteElapsedSeconds, setSuiteElapsedSeconds] = useState(0)
  const suiteStartedAt = useRef<number | null>(null)
  const activeOperation = useRef(false)

  useEffect(() => {
    if (!suiteRunning || suiteStartedAt.current === null) return

    const updateElapsed = () => {
      if (suiteStartedAt.current !== null) {
        setSuiteElapsedSeconds(Math.floor((performance.now() - suiteStartedAt.current) / 1000))
      }
    }
    const interval = window.setInterval(updateElapsed, 1_000)
    updateElapsed()
    return () => window.clearInterval(interval)
  }, [suiteRunning])

  const selectScenario = (scenario: ScenarioId) => {
    if (activeOperation.current) return
    setSelected(scenario)
    setReport(null)
    setSeries({})
    setError(null)
  }

  const startScenario = async () => {
    if (activeOperation.current) return
    activeOperation.current = true
    setRunning(true)
    setReport(null)
    setSeries({})
    setError(null)
    try {
      const { runScenario } = await import('./research-lab')
      const next = await runScenario(selected, PAGE_CYCLES, (variant, sample) => {
        setSeries((current) => ({
          ...current,
          [variant]: [...(current[variant] ?? []), sample],
        }))
      })
      setSeries(next.series)
      setReport(next)
    } catch (caught) {
      setError(explain(caught, 'The test could not run.'))
    } finally {
      activeOperation.current = false
      setRunning(false)
    }
  }

  const startSuite = async () => {
    if (activeOperation.current) return
    activeOperation.current = true
    suiteStartedAt.current = performance.now()
    setSuiteElapsedSeconds(0)
    setSuiteRunning(true)
    setSuite(null)
    setError(null)
    try {
      const { runResearchSuite } = await import('./research-lab')
      setSuite(await runResearchSuite(5, PAGE_CYCLES))
    } catch (caught) {
      setError(explain(caught, 'The full set could not run.'))
    } finally {
      if (suiteStartedAt.current !== null) {
        setSuiteElapsedSeconds(Math.round((performance.now() - suiteStartedAt.current) / 1000))
      }
      suiteStartedAt.current = null
      activeOperation.current = false
      setSuiteRunning(false)
    }
  }

  const downloadSuite = async (format: 'json' | 'csv') => {
    if (!suite) return
    try {
      const { downloadResearchSuite } = await import('./research-lab')
      downloadResearchSuite(suite, format)
    } catch (caught) {
      setError(explain(caught, 'The results could not be downloaded.'))
    }
  }

  const failedChecks = suite
    ? Object.values(suite.scenarioSummary).reduce((sum, item) => sum + item.failedAssertions, 0)
    : 0
  const suiteStatus = suiteRunning
    ? 'Warming up, then running all six tests five times.'
    : suite
      ? `Finished in ${formatElapsed(suiteElapsedSeconds)}. ${failedChecks === 0 ? 'Every check passed.' : `${failedChecks} checks failed. The download lists them.`}`
      : ''

  return (
    <div id="top">
      <SiteHeader name={BRAND} nav={NAV} sourceUrl={REPO_URL} />

      <main id="main">
        <Hero />
        <Difference />
        <Lab
          selected={selected}
          onSelect={selectScenario}
          report={report}
          series={series}
          running={running}
          error={error}
          onRun={() => void startScenario()}
          suite={suite}
          suiteRunning={suiteRunning}
          suiteElapsedSeconds={suiteElapsedSeconds}
          suiteStatus={suiteStatus}
          onRunSuite={() => void startSuite()}
          onDownload={(format) => void downloadSuite(format)}
        />
        <Decide />
        <QuickStart />
        <Limits />
        <BuiltBy />
      </main>

      <SiteFooter
        name={BRAND}
        blurb="Free and open source, MIT licensed."
        links={SIBLING_SITES}
      />
    </div>
  )
}
