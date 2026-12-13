/* Everything that renders a measurement. Charts and tables only: no state, no
 * running, no fetching. Each one takes a finished result and draws it, which is
 * why they are all trivially testable and why the chart can carry a text
 * description without asking anyone.
 */

import type { BenchmarkVariant, MemorySample } from '../webgl-lab'
import type { ResearchSuite, ScenarioReport } from '../research-lab'
import { variantMeta, variants } from '../site'
import type { ResultRow } from './plain'

export function MemoryChart({ series }: { series: Partial<Record<BenchmarkVariant, MemorySample[]>> }) {
  const width = 760
  const height = 220
  const inset = 10
  const populated = Object.entries(series) as [BenchmarkVariant, MemorySample[]][]
  const all = populated.flatMap(([, samples]) => samples)
  const maxCycle = Math.max(1, ...all.map((sample) => sample.cycle))
  const maxValue = Math.max(4, ...all.map((sample) => sample.geometries + sample.textures))
  const points = (samples: MemorySample[]) => samples.map((sample) => {
    const x = inset + (sample.cycle / maxCycle) * (width - inset * 2)
    const total = sample.geometries + sample.textures
    const y = height - inset - (total / maxValue) * (height - inset * 2)
    return `${x},${y}`
  }).join(' ')
  const chartDescription = all.length === 0
    ? 'Empty until the test is run.'
    : populated.map(([variant, samples]) => {
      const final = samples.at(-1)
      return `${variantMeta[variant].label} ends at ${(final?.geometries ?? 0) + (final?.textures ?? 0)} items.`
    }).join(' ')

  return (
    <div className="chart-wrap">
      <p className="chart-axis-label">Items in graphics memory</p>
      <svg
        className="memory-chart"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-labelledby="memory-chart-title memory-chart-description"
      >
        <title id="memory-chart-title">Items in graphics memory each time the scene is opened and closed</title>
        <desc id="memory-chart-description">{chartDescription}</desc>
        {[0, 1, 2, 3].map((line) => {
          const y = inset + (line / 4) * (height - inset * 2)
          return <line key={line} x1={inset} x2={width - inset} y1={y} y2={y} className="grid-line" />
        })}
        <line x1={inset} x2={width - inset} y1={height - inset} y2={height - inset} className="axis-line" />
        {populated.map(([variant, samples]) => samples.length > 0 && (
          <polyline
            key={variant}
            className={`chart-line ${variantMeta[variant].className}`}
            points={points(samples)}
          />
        ))}
      </svg>
      <p className="chart-axis-label chart-axis-x">Times opened and closed</p>
    </div>
  )
}

/** The short comparison. The same rows are shown before a run, with nothing in
 *  them, so the result fills a shape the reader has already seen. */
export function ResultRows({ rows }: { rows: readonly ResultRow[] }) {
  return (
    <dl className="result-rows">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>
            {row.variant && <i className={`series-key ${variantMeta[row.variant].className}`} aria-hidden="true" />}
            {row.label}
          </dt>
          <dd className={row.outcome ? `is-${row.tone ?? 'plain'}` : 'is-waiting'}>
            {row.outcome ?? 'Not run yet'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function AssertionList({ report }: { report: ScenarioReport }) {
  return (
    <ul className="assertion-list">
      {report.assertions.map((assertion) => (
        <li key={assertion.label} className={assertion.passed ? 'assertion-pass' : 'assertion-fail'}>
          <span className="assertion-mark">{assertion.passed ? 'PASS' : 'FAIL'}</span>
          <div>
            <strong>{assertion.label}</strong>
            <p>{assertion.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function ComparisonTable({ report }: { report: ScenarioReport }) {
  return (
    <div className="metrics-table-wrap comparison-table-wrap">
      <table className="metrics-table comparison-table">
        <caption>All four approaches in this test</caption>
        <thead>
          <tr>
            <th scope="col">Approach</th>
            <th scope="col">Outcome</th>
            <th scope="col">Measured</th>
            <th scope="col">Detail</th>
          </tr>
        </thead>
        <tbody>
          {variants.map((variant) => {
            const comparison = report.comparisons.find((item) => item.variant === variant)
            return (
              <tr key={variant}>
                <th scope="row">{variantMeta[variant].label}</th>
                <td>{comparison?.outcome.replaceAll('-', ' ') ?? 'not reported'}</td>
                <td>{comparison?.measured ? 'Yes' : 'No'}</td>
                <td>{comparison?.detail ?? 'No comparison was reported.'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function SuiteSummaryTable({ suite }: { suite: ResearchSuite }) {
  return (
    <div className="suite-summary">
      <table>
        <caption>Items left in graphics memory at the end of each run</caption>
        <thead>
          <tr>
            <th scope="col">Approach</th>
            <th scope="col">Mean</th>
            <th scope="col">Range</th>
            <th scope="col">Variance</th>
          </tr>
        </thead>
        <tbody>
          {variants.map((variant) => (
            <tr key={variant}>
              <th scope="row">{variantMeta[variant].label}</th>
              <td>{suite.summary[variant].mean.toFixed(1)}</td>
              <td>{suite.summary[variant].minimum}-{suite.summary[variant].maximum}</td>
              <td>{suite.summary[variant].variance.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
