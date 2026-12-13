import { ArrowIcon, DownloadIcon, TabPicker } from '../chrome'
import { plainResult, previewFor } from '../lab/plain'
import { AssertionList, ComparisonTable, MemoryChart, ResultRows } from '../lab/readouts'
import { pageScenarios, type ScenarioId } from '../research-model'
import type { BenchmarkVariant, MemorySample } from '../webgl-lab'
import type { ScenarioReport } from '../research-lab'
import { Suite, type SuiteProps } from './Suite'

function downloadScenario(report: ScenarioReport): void {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `dispose-guard-${report.scenario}-${report.measuredAt.slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

const tabs = pageScenarios.map(({ id, plain }) => ({ id, title: plain.question }))

export interface LabProps extends SuiteProps {
  selected: ScenarioId
  onSelect: (scenario: ScenarioId) => void
  report: ScenarioReport | null
  series: Partial<Record<BenchmarkVariant, MemorySample[]>>
  error: string | null
  onRun: () => void
}

export function Lab({ selected, onSelect, report, series, error, onRun, ...suite }: LabProps) {
  const { running, suiteRunning } = suite
  const definition = pageScenarios.find((scenario) => scenario.id === selected) ?? pageScenarios[0]
  const preview = previewFor(selected)
  const result = report ? plainResult(report) : null
  const verdictState = error || result?.passed === false ? ' is-fail' : result ? ' is-pass' : ''

  return (
    <section id="lab" className="lab section-shell" aria-labelledby="lab-title">
      <div className="lab-heading">
        <h2 id="lab-title">Test it in your browser</h2>
        <p>Each test runs real Three.js code in this tab and reports what it finds.</p>
      </div>

      <TabPicker
        legend="Choose a test"
        tabs={tabs}
        selected={selected}
        onSelect={onSelect}
        disabled={running || suiteRunning}
      />

      <div className="experiment-layout">
        <article className="experiment-brief" aria-labelledby="scenario-title">
          <h3 id="scenario-title">{definition.plain.question}</h3>
          <p>{definition.plain.about}</p>
          <p className="technical-name">Technical name: {definition.title}</p>
          <button
            className="button button-primary experiment-run"
            type="button"
            onClick={onRun}
            disabled={running || suiteRunning}
          >
            {running ? 'Running...' : report ? 'Run it again' : 'Run this test'}
            {!running && <ArrowIcon />}
          </button>
        </article>

        <article className="experiment-results" aria-labelledby="result-verdict" aria-busy={running}>
          <div className={`verdict${verdictState}`} role="status" aria-live="polite">
            <p id="result-verdict">
              {error ?? result?.verdict ?? (running ? 'Running the test...' : 'Not run yet')}
            </p>
            {!error && <p className="verdict-note">{result ? result.note : preview.text}</p>}
          </div>

          {selected === 'unique' && <MemoryChart series={series} />}
          <ResultRows rows={result?.rows ?? preview.rows} />

          {report && (
            <details className="evidence">
              <summary>Show the evidence</summary>
              <div className="evidence-head">
                <p>
                  {report.renderer}. {report.cycles} rounds, finished
                  at {new Date(report.measuredAt).toLocaleTimeString('en-GB')}.
                </p>
                <button className="text-button" type="button" onClick={() => downloadScenario(report)}>
                  <DownloadIcon /> JSON
                </button>
              </div>
              <AssertionList report={report} />
              <ComparisonTable report={report} />
            </details>
          )}
        </article>
      </div>

      <Suite {...suite} />
    </section>
  )
}
