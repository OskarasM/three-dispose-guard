import { DownloadIcon } from '../chrome'
import { SuiteSummaryTable } from '../lab/readouts'
import { METHOD_URL, formatElapsed } from '../site'
import type { ResearchSuite } from '../research-lab'

export interface SuiteProps {
  suite: ResearchSuite | null
  suiteRunning: boolean
  running: boolean
  suiteElapsedSeconds: number
  suiteStatus: string
  onRunSuite: () => void
  onDownload: (format: 'json' | 'csv') => void
}

/** The whole protocol behind one button, for a reader who wants the raw data. */
export function Suite({
  suite,
  suiteRunning,
  running,
  suiteElapsedSeconds,
  suiteStatus,
  onRunSuite,
  onDownload,
}: SuiteProps) {
  return (
    <div className="suite-panel">
      <div>
        <h3>Want the raw data?</h3>
        <p>
          Run the full set: these four tests and two more technical ones, five times each.
          It can take a few minutes, and you can then download every sample. <a href={METHOD_URL}>How it is measured</a>
        </p>
      </div>
      <div className="suite-actions">
        {suite && (
          <>
            <button className="text-button" type="button" onClick={() => onDownload('json')}>
              <DownloadIcon /> JSON
            </button>
            <button className="text-button" type="button" onClick={() => onDownload('csv')}>
              <DownloadIcon /> CSV
            </button>
          </>
        )}
        <button
          className="button button-secondary"
          type="button"
          onClick={onRunSuite}
          disabled={suiteRunning || running}
        >
          {suiteRunning ? `Running ${formatElapsed(suiteElapsedSeconds)}` : 'Run the full set'}
        </button>
      </div>
      <div className={suiteStatus ? 'suite-progress' : 'sr-only'}>
        <p role="status" aria-live="polite">{suiteStatus}</p>
        {suiteRunning && (
          <div className="suite-progress-track" role="progressbar" aria-label="Full set of tests">
            <span />
          </div>
        )}
      </div>
      {suite && <SuiteSummaryTable suite={suite} />}
    </div>
  )
}
